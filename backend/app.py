"""Small same-origin enquiry service for a single Lightsail instance."""
import csv
import io
import json
import os
import re
import secrets
import sqlite3
import time
import uuid
from contextlib import closing
from datetime import datetime, timedelta, timezone
from functools import wraps
from pathlib import Path

from backend.lms import SCHEMA as LMS_SCHEMA

from flask import Flask, abort, g, jsonify, redirect, render_template, request, session, url_for, Response
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.security import check_password_hash

ROOT = Path(__file__).resolve().parents[1]
LEGACY_NOTICE = '2026-12-enquiry-v1'
PARTNER_NOTICE = '2026-12-guidance-v2'
DIRECT_NOTICE = '2026-12-direct-v3'


def create_app(overrides=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(
        SECRET_KEY=os.environ.get('SESSION_SECRET'),
        DATABASE=os.environ.get('DATABASE_PATH', '/var/lib/getupuni/leads.sqlite3'),
        ADMIN_USER=os.environ.get('ADMIN_USER', 'owner'),
        ADMIN_PASSWORD_HASH=os.environ.get('ADMIN_PASSWORD_HASH', ''),
        ADMIN_AUTH_VERSION=os.environ.get('ADMIN_AUTH_VERSION', 'initial'),
        SESSION_COOKIE_NAME='getupuni_session',
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SECURE=os.environ.get('APP_ENV') == 'production',
        SESSION_COOKIE_SAMESITE='Lax',
        PERMANENT_SESSION_LIFETIME=timedelta(hours=12),
        MAX_CONTENT_LENGTH=8192,
        MAX_FORM_MEMORY_SIZE=8192,
        MAX_FORM_PARTS=12,
        TRUSTED_HOSTS=os.environ.get('ALLOWED_HOSTS', 'localhost,127.0.0.1,getupuni.in,www.getupuni.in').split(','),
        TESTING=False,
    )
    if overrides:
        app.config.update(overrides)
    if not app.config['SECRET_KEY'] or not app.config['ADMIN_PASSWORD_HASH']:
        raise RuntimeError('SESSION_SECRET and ADMIN_PASSWORD_HASH must be configured.')
    if os.environ.get('TRUST_PROXY') == '1':
        # Exactly one local reverse proxy. Gunicorn itself binds to loopback only.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
    colleges = json.loads((ROOT / 'public/data/colleges.json').read_text())
    college_names = {c['id']: c['name'] for c in colleges}
    landing_pages = sorted(
        [{'name': 'Graphic Era 2027 (revamped page)' if college['id'] == 'geu' else college['name'], 'path': college['route']} for college in colleges if college['route'].startswith('/lp/')]
        + [
            {'name': 'UPES Dehradun (original page)', 'path': '/lp/upes-dehradun'},
            {'name': 'UPES 2027 (revamped page)', 'path': '/lp/upes-2027'},
            {'name': 'Graphic Era University (original page)', 'path': '/lp/graphic-era-2027'},
        ],
        key=lambda page: (page['name'].casefold(), page['path']),
    )
    states = set(json.loads((ROOT / 'public/data/places.json').read_text()))
    states.update(['Pondicherry', 'Puducherry', 'Dadra and Nagar Haveli and Daman and Diu'])
    data_path = Path(app.config['DATABASE'])
    data_path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(data_path)) as db:
        db.executescript('''
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS enquiries (
              id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, request_key TEXT NOT NULL,
              tenant TEXT NOT NULL DEFAULT 'getupuni',
              name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
              college_id TEXT NOT NULL DEFAULT '', campus_id TEXT NOT NULL DEFAULT '',
              state TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', course TEXT NOT NULL DEFAULT '',
              status TEXT NOT NULL DEFAULT 'contact_saved', landing_path TEXT NOT NULL,
              attribution TEXT NOT NULL DEFAULT '{}', consent_version TEXT NOT NULL,
              consent_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
              UNIQUE(owner_id, request_key)
            );
            CREATE INDEX IF NOT EXISTS enquiry_created ON enquiries(created_at DESC);
            CREATE INDEX IF NOT EXISTS enquiry_college ON enquiries(college_id, status);
            CREATE TABLE IF NOT EXISTS rate_events (bucket TEXT NOT NULL, client TEXT NOT NULL, happened REAL NOT NULL);
            CREATE INDEX IF NOT EXISTS rate_lookup ON rate_events(bucket, client, happened);
        ''')
        # Acquire the write lock before inspection so concurrent workers migrate once.
        db.execute('BEGIN IMMEDIATE')
        columns = {row[1] for row in db.execute('PRAGMA table_info(enquiries)')}
        for column, spec in {
            'partner_consent': 'INTEGER NOT NULL DEFAULT 0',
            'partner_consent_at': "TEXT NOT NULL DEFAULT ''",
            'partner_withdrawn_at': "TEXT NOT NULL DEFAULT ''",
            'contact_withdrawn_at': "TEXT NOT NULL DEFAULT ''",
        }.items():
            if column not in columns:
                db.execute(f'ALTER TABLE enquiries ADD COLUMN {column} {spec}')
        db.commit()
        db.executescript(LMS_SCHEMA)
    os.chmod(data_path, 0o600)

    def db():
        if 'db' not in g:
            g.db = sqlite3.connect(data_path, timeout=10)
            g.db.row_factory = sqlite3.Row
            g.db.execute('PRAGMA busy_timeout=10000')
        return g.db

    @app.teardown_appcontext
    def close_db(_error):
        if 'db' in g:
            g.db.close()

    def now():
        return datetime.now(timezone.utc).isoformat(timespec='seconds')

    def visitor():
        if 'visitor_id' not in session:
            session['visitor_id'] = secrets.token_urlsafe(24)
        if 'csrf' not in session:
            session['csrf'] = secrets.token_urlsafe(32)
        session.permanent = True
        return session['visitor_id']

    def limited(bucket, maximum, window):
        # Persist across worker restarts; never store the raw client address.
        import hmac
        import hashlib
        client = hmac.new(str(app.config['SECRET_KEY']).encode(), (request.remote_addr or 'unknown').encode(), hashlib.sha256).hexdigest()
        current = time.time()
        connection = db()
        with connection:
            connection.execute('BEGIN IMMEDIATE')
            connection.execute('DELETE FROM rate_events WHERE happened < ?', (current - 86400,))
            count = connection.execute('SELECT count(*) FROM rate_events WHERE bucket=? AND client=? AND happened>?', (bucket, client, current-window)).fetchone()[0]
            if count >= maximum:
                return True
            connection.execute('INSERT INTO rate_events VALUES (?,?,?)', (bucket, client, current))
        return False

    def csrf_valid():
        origin = request.headers.get('Origin', '')
        expected = request.host_url.rstrip('/')
        token = request.headers.get('X-CSRF-Token', '') if request.is_json else request.form.get('csrf', '')
        return origin == expected and bool(token) and secrets.compare_digest(token, session.get('csrf', ''))

    @app.before_request
    def protect():
        if request.method in ('POST', 'PATCH', 'PUT', 'DELETE') and not csrf_valid():
            if request.path.startswith('/api/'):
                return jsonify(error='Your session expired. Refresh the page and try again.'), 403
            abort(403)

    @app.after_request
    def headers(response):
        response.headers['Cache-Control'] = 'no-store'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Referrer-Policy'] = 'same-origin'
        response.headers['X-Frame-Options'] = 'DENY'
        response.headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"
        return response

    @app.errorhandler(413)
    def too_large(_):
        return jsonify(error='The request is too large.'), 413

    @app.errorhandler(sqlite3.OperationalError)
    def database_error(error):
        app.logger.error('Database operation unavailable: %s', type(error).__name__)
        return jsonify(error='We could not save your enquiry. Please retry.'), 503

    def text(data, key, maximum=120):
        value = data.get(key, '')
        if not isinstance(value, str):
            return ''
        value = value.strip()
        if len(value) > maximum or re.search(r'[\x00-\x1f\x7f]', value):
            return ''
        return value

    def contact(data):
        name, email = text(data, 'name', 80), text(data, 'email', 254).lower()
        phone = re.sub(r'\D', '', text(data, 'phone', 20))
        if len(phone) == 12 and phone.startswith('91'):
            phone = phone[2:]
        if len(phone) == 11 and phone.startswith('0'):
            phone = phone[1:]
        errors = {}
        if len(name) < 2 or not all(c.isalpha() or c in " .'-" for c in name):
            errors['name'] = 'Enter your full name.'
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]{2,}', email):
            errors['email'] = 'Enter a valid email address.'
        if not re.fullmatch(r'[6-9]\d{9}', phone):
            errors['phone'] = 'Enter a valid Indian mobile number.'
        if data.get('consent') is not True:
            errors['contactConsent'] = 'Please agree to contact about your enquiry.'
        version = data.get('consentVersion', LEGACY_NOTICE)
        if version not in (LEGACY_NOTICE, PARTNER_NOTICE, DIRECT_NOTICE):
            errors['contactConsent'] = 'Refresh the page to review the current contact choices.'
        if version == PARTNER_NOTICE and type(data.get('partnerConsent')) is not bool:
            errors['partnerConsent'] = 'Choose whether partner colleges may contact you.'
        if version != PARTNER_NOTICE and data.get('partnerConsent') not in (None, False):
            errors['partnerConsent'] = 'This notice covers direct replies only.'
        college = text(data, 'collegeId', 70)
        if college and college not in college_names:
            errors['university'] = 'Choose a listed college.'
        campus = text(data, 'campusId', 70)
        course = text(data, 'course', 240)
        if campus and (campus not in college_names or not campus.startswith('amity-') or campus == 'amity-all' or college not in ('amity-all', campus)):
            errors['campus'] = 'Choose a listed campus for this university.'
        if data.get('course') and not course:
            errors['course'] = 'Choose a shorter course description.'
        return (name, email, phone, college, campus, course), errors

    @app.get('/api/session')
    def get_session():
        visitor()
        return jsonify(csrfToken=session['csrf'])

    @app.get('/api/health')
    def health():
        db().execute('SELECT 1').fetchone()
        return jsonify(status='ok')

    @app.post('/api/enquiries')
    def save_contact():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify(error='Send a valid enquiry.'), 400
        if data.get('website'):
            return jsonify(error='Unable to accept this enquiry.'), 422
        values, errors = contact(data)
        key = text(data, 'requestKey', 80)
        if not re.fullmatch(r'[a-zA-Z0-9-]{16,80}', key):
            errors['requestKey'] = 'Please refresh and try again.'
        if errors:
            return jsonify(error='Check the highlighted fields.', fields=errors), 422
        owner = visitor()
        existing = db().execute('SELECT id,status FROM enquiries WHERE owner_id=? AND request_key=?', (owner, key)).fetchone()
        if existing:
            return jsonify(id=existing['id'], status=existing['status']), 200
        if limited('enquiry-minute', 8, 60) or limited('enquiry-hour', 40, 3600):
            return jsonify(error='Too many requests. Please try again later.'), 429
        landing = text(data, 'landingPath', 180)
        if not landing.startswith('/') or '?' in landing or '#' in landing:
            landing = '/'
        attribution = data.get('attribution', {})
        attribution = {k: text(attribution, k, 150) for k in ('utm_source','utm_medium','utm_campaign','utm_content','utm_term')} if isinstance(attribution, dict) else {}
        lead_id, timestamp = str(uuid.uuid4()), now()
        version = data.get('consentVersion', LEGACY_NOTICE)
        partners = version == PARTNER_NOTICE and data['partnerConsent']
        with db() as connection:
            connection.execute('''INSERT OR IGNORE INTO enquiries
              (id,owner_id,request_key,name,email,phone,college_id,campus_id,course,landing_path,attribution,consent_version,consent_at,created_at,updated_at,partner_consent,partner_consent_at)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
              (lead_id,owner,key,*values,landing,json.dumps(attribution),version,timestamp,timestamp,timestamp,partners,timestamp if partners else ''))
        saved = db().execute('SELECT id,status FROM enquiries WHERE owner_id=? AND request_key=?',(owner,key)).fetchone()
        return jsonify(id=saved['id'],status=saved['status']), 201

    def owned_lead(lead_id):
        return db().execute("SELECT * FROM enquiries WHERE id=? AND owner_id=? AND contact_withdrawn_at=''", (lead_id, session.get('visitor_id',''))).fetchone()

    @app.patch('/api/enquiries/<lead_id>/contact')
    def update_contact(lead_id):
        if limited('enquiry-update', 60, 60):
            return jsonify(error='Too many updates. Please try again shortly.'), 429
        if not owned_lead(lead_id):
            return jsonify(error='This enquiry is not available in this session.'), 404
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify(error='Send a valid enquiry.'), 400
        values, errors = contact(data)
        if errors:
            return jsonify(error='Check the highlighted fields.',fields=errors),422
        version = data.get('consentVersion', LEGACY_NOTICE)
        partners = version == PARTNER_NOTICE and data['partnerConsent']
        timestamp = now()
        with db() as connection:
            changed = connection.execute("""UPDATE enquiries SET name=?,email=?,phone=?,college_id=?,campus_id=?,course=?,
                consent_at=?,updated_at=?,consent_version=?,
                partner_withdrawn_at=CASE WHEN partner_consent=1 AND ?=0 THEN ? WHEN ?=1 THEN '' ELSE partner_withdrawn_at END,
                partner_consent_at=CASE WHEN ?=1 THEN ? ELSE partner_consent_at END, partner_consent=?
                WHERE id=? AND owner_id=? AND contact_withdrawn_at=''""",
                (*values,timestamp,timestamp,version,partners,timestamp,partners,partners,timestamp,partners,lead_id,session['visitor_id']))
            if not changed.rowcount:
                return jsonify(error='This enquiry is closed.'), 404
            status = connection.execute('SELECT status FROM enquiries WHERE id=?',(lead_id,)).fetchone()['status']
        return jsonify(id=lead_id,status=status)

    @app.patch('/api/enquiries/<lead_id>/preferences')
    def save_preferences(lead_id):
        if limited('enquiry-update', 60, 60):
            return jsonify(error='Too many updates. Please try again shortly.'), 429
        if not owned_lead(lead_id):
            return jsonify(error='This enquiry is not available in this session.'),404
        data = request.get_json(silent=True)
        if not isinstance(data,dict):
            return jsonify(error='Send valid study preferences.'),400
        state, city, course = text(data,'state',70), text(data,'city',100), text(data,'course',240)
        college, campus = text(data,'collegeId',70), text(data,'campusId',70)
        errors={}
        if state not in states: errors['state']='Select your state.'
        if len(city)<2: errors['city']='Enter your city.'
        if len(course)<2: errors['course']='Select a course or area of interest.'
        if college and college not in college_names: errors['university']='Choose a listed college.'
        if campus and (campus not in college_names or not campus.startswith('amity-') or campus=='amity-all' or college not in ('amity-all',campus)): errors['campus']='Choose a listed campus for this university.'
        if errors: return jsonify(error='Check the highlighted fields.',fields=errors),422
        with db() as connection:
            changed = connection.execute('''UPDATE enquiries SET state=?,city=?,course=?,college_id=?,campus_id=?,
              status='preferences_saved',updated_at=? WHERE id=? AND owner_id=? AND length(contact_withdrawn_at)=0''',
              (state,city,course,college,campus,now(),lead_id,session['visitor_id']))
            if not changed.rowcount:
                return jsonify(error='This enquiry is closed.'), 404
        return jsonify(id=lead_id,status='preferences_saved')

    def withdraw(where, parameters, scope):
        timestamp = now()
        with db() as connection:
            connection.execute(f"""UPDATE enquiries SET
                partner_withdrawn_at=CASE WHEN partner_consent=1 THEN ? ELSE partner_withdrawn_at END,
                partner_consent=0,
                contact_withdrawn_at=CASE WHEN ?='all' THEN ? ELSE contact_withdrawn_at END,
                updated_at=?
                WHERE {where} AND contact_withdrawn_at='' AND (partner_consent=1 OR ?='all')""",
                (timestamp,scope,timestamp,timestamp,*parameters,scope))

    @app.post('/api/contact-preferences/withdraw')
    def withdraw_session():
        data = request.get_json(silent=True)
        scope = data.get('scope') if isinstance(data, dict) else None
        if scope not in ('partners','all'):
            return jsonify(error='Choose the contact permission you want to withdraw.'), 422
        if limited('enquiry-update',60,60):
            return jsonify(error='Please try again shortly.'), 429
        withdraw('owner_id=?', (visitor(),), scope)
        return jsonify(status='saved', scope=scope)

    def admin_required(fn):
        @wraps(fn)
        def wrapped(*args,**kwargs):
            if not session.get('admin') or session.get('admin_version') != app.config['ADMIN_AUTH_VERSION']:
                return redirect(url_for('login'))
            return fn(*args,**kwargs)
        return wrapped

    @app.route('/admin/login',methods=['GET','POST'])
    def login():
        visitor()
        error = None
        if request.method=='POST':
            if limited('admin-login',5,900):
                return render_template('login.html',csrf=session['csrf'],error='Please wait before trying again.'),429
            user=request.form.get('username','').strip().lower()
            password=request.form.get('password','')
            valid=check_password_hash(app.config['ADMIN_PASSWORD_HASH'],password[:512])
            if secrets.compare_digest(user,app.config['ADMIN_USER'].lower()) and valid:
                session.clear();visitor();session['admin']=True;session['admin_version']=app.config['ADMIN_AUTH_VERSION']
                return redirect(url_for('dashboard'))
            error='The sign-in details are not correct.'
        return render_template('login.html',csrf=session['csrf'],error=error)

    @app.post('/admin/logout')
    def logout():
        session.clear()
        return redirect(url_for('login'))

    def lead_filter():
        clauses,parameters=[],[]
        status=request.args.get('status','')
        college=request.args.get('college','')
        if status in ('contact_saved','preferences_saved'):
            clauses.append('status=?');parameters.append(status)
        if college in college_names:
            clauses.append('(college_id=? OR campus_id=?)');parameters.extend([college,college])
        return (' WHERE '+' AND '.join(clauses) if clauses else ''),parameters,status,college

    @app.get('/admin')
    @app.get('/admin/')
    @admin_required
    def dashboard():
        where,params,status,college=lead_filter()
        try: page=max(1,min(int(request.args.get('page','1')),10000))
        except ValueError: page=1
        leads=db().execute('SELECT * FROM enquiries'+where+' ORDER BY created_at DESC LIMIT 50 OFFSET ?',(*params,(page-1)*50)).fetchall()
        total=db().execute('SELECT count(*) FROM enquiries'+where,params).fetchone()[0]
        counts=dict(db().execute('SELECT status,count(*) FROM enquiries GROUP BY status').fetchall())
        return render_template('dashboard.html',leads=leads,counts=counts,total=total,page=page,status=status,college=college,colleges=college_names,csrf=session['csrf'],admin_user=app.config['ADMIN_USER'])

    @app.get('/admin/landing-pages')
    @admin_required
    def admin_landing_pages():
        counts = dict(db().execute("SELECT landing_path,count(*) FROM enquiries WHERE landing_path LIKE '/lp/%' GROUP BY landing_path").fetchall())
        pages = [{**page, 'url': 'https://getupuni.in' + page['path'], 'leads': counts.get(page['path'], 0)} for page in landing_pages]
        return render_template('landing_pages.html', pages=pages, csrf=session['csrf'])

    @app.post('/admin/enquiries/<lead_id>/delete')
    @admin_required
    def admin_delete_lead(lead_id):
        if request.form.get('confirm') != 'DELETE':
            abort(400)
        connection = db()
        with connection:
            connection.execute('BEGIN IMMEDIATE')
            deleted = connection.execute('DELETE FROM enquiries WHERE id=?', (lead_id,)).rowcount
        if not deleted:
            abort(404)
        return redirect(url_for('dashboard'))

    @app.post('/admin/enquiries/<lead_id>/withdraw')
    @admin_required
    def admin_withdraw(lead_id):
        scope = request.form.get('scope')
        if scope not in ('partners','all'):
            abort(400)
        withdraw('id=?', (lead_id,), scope)
        return redirect(url_for('dashboard'))

    @app.get('/admin/export.csv')
    @admin_required
    def export():
        where,params,_,_=lead_filter()
        fields=['id','created_at','updated_at','status','name','email','phone','college_id','campus_id','state','city','course','landing_path','attribution','consent_at','consent_version','partner_consent','partner_consent_at','partner_withdrawn_at','contact_withdrawn_at']
        if request.args.get('scope') == 'partner':
            where += (' AND ' if where else ' WHERE ') + "partner_consent=1 AND contact_withdrawn_at=''"
            fields = ['name','email','phone','college_id','campus_id','state','city','course','partner_consent_at','consent_version']
        rows=db().execute('SELECT '+','.join(fields)+' FROM enquiries'+where+' ORDER BY created_at DESC LIMIT 10000',params).fetchall()
        output=io.StringIO();writer=csv.writer(output);writer.writerow(fields)
        for row in rows:
            writer.writerow(["'"+str(v) if str(v).startswith(('=','+','-','@','\t','\r')) else str(v) for v in row])
        return Response(output.getvalue(),mimetype='text/csv',headers={'Content-Disposition':'attachment; filename=getupuni-enquiries.csv'})

    return app
