"""Transactional delivery of new enquiries to the internal admissions LMS."""
import http.client
import json
import logging
import os
import sqlite3
import time
from contextlib import closing
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

ENDPOINT = 'https://lms.dekhocampus.com/api/inbound/generic-lead'
SCHEMA = """
CREATE TABLE IF NOT EXISTS lms_delivery (
    lead_id TEXT PRIMARY KEY, revision INTEGER NOT NULL DEFAULT 1,
    delivered INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
    next_try INTEGER NOT NULL DEFAULT 0, result TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS lms_hold (id INTEGER PRIMARY KEY CHECK(id=1), reason TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS lms_due ON lms_delivery(next_try) WHERE delivered < revision;
CREATE TRIGGER IF NOT EXISTS lms_new AFTER INSERT ON enquiries BEGIN
    INSERT INTO lms_delivery(lead_id) VALUES(NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS lms_changed
AFTER UPDATE OF name,email,phone,state,city,course,college_id,campus_id ON enquiries
WHEN (OLD.name,OLD.email,OLD.phone,OLD.state,OLD.city,OLD.course,OLD.college_id,OLD.campus_id)
  IS NOT (NEW.name,NEW.email,NEW.phone,NEW.state,NEW.city,NEW.course,NEW.college_id,NEW.campus_id)
BEGIN
    UPDATE lms_delivery SET revision=revision+1,next_try=0,attempts=0 WHERE lead_id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS lms_removed AFTER DELETE ON enquiries BEGIN
    DELETE FROM lms_delivery WHERE lead_id=OLD.id;
END;
CREATE TRIGGER IF NOT EXISTS lms_withdrawn AFTER UPDATE OF contact_withdrawn_at ON enquiries
WHEN NEW.contact_withdrawn_at <> '' BEGIN
    DELETE FROM lms_delivery WHERE lead_id=NEW.id;
END;
INSERT INTO lms_delivery(lead_id)
SELECT id FROM enquiries WHERE contact_withdrawn_at=''
ON CONFLICT(lead_id) DO NOTHING;
"""

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def deliver(db, key, opener):
    if db.execute("SELECT 1 FROM lms_hold WHERE id=1").fetchone():
        return False
    row = db.execute("""SELECT e.*, q.revision, q.attempts FROM lms_delivery q
        JOIN enquiries e ON e.id=q.lead_id WHERE q.delivered < q.revision AND
        q.next_try <= ? AND e.contact_withdrawn_at='' ORDER BY q.next_try,q.rowid LIMIT 1""",
        (int(time.time()),)).fetchone()
    if row is None:
        return False
    college = row['campus_id'] or row['college_id'] or 'getupuni'
    campaign = {'geu':'graphic_era', 'amity-all':'amity', 'imsUnison':'ims_unison'}.get(college, college.replace('-', '_').lower())
    payload = {k:row[k] for k in ('name','email','city','state','course')}
    payload.update(api_key=key, external_id=row['id'], mobile=row['phone'], source='DGG27', medium='DGG27', campaign=campaign+'1')
    if row['revision'] > 1:
        payload['preference_revision'] = row['revision']
    req = Request(ENDPOINT, data=json.dumps(payload).encode(), headers={'Content-Type':'application/json','Accept':'application/json','User-Agent':'GetUpUni-LMS/1.0 (+https://getupuni.in/contact)'}, method='POST')
    try:
        with opener.open(req, timeout=12) as response:
            raw = response.read(65536)
            result = 'HTTP '+str(response.status)
            reply = json.loads(raw)
            if not isinstance(reply, dict) or reply.get('accepted') is not True or not reply.get('lead_id'):
                raise ValueError('Missing LMS acknowledgement')
            if row['revision'] > 1 and reply.get('preference_revision', 0) != row['revision']:
                raise ValueError('Missing LMS preference acknowledgement')
    except (OSError, ValueError, http.client.HTTPException) as exc:
        reason = 'HTTP '+str(exc.code) if isinstance(exc,HTTPError) else type(exc).__name__
        delay = min(900, 5 * 2**min(row['attempts'],8))
        with db:
            if isinstance(exc,HTTPError) and exc.code in (401,403):
                db.execute('INSERT OR REPLACE INTO lms_hold(id,reason) VALUES(1,?)',(reason,))
            db.execute('UPDATE lms_delivery SET attempts=attempts+1,next_try=?,result=? WHERE lead_id=? AND revision=?',
                       (int(time.time())+delay,reason,row['id'],row['revision']))
        logging.warning('LMS retry scheduled (%s)', reason)
    else:
        with db:
            db.execute('UPDATE lms_delivery SET delivered=?,attempts=0,next_try=0,result=? WHERE lead_id=?',
                       (row['revision'],result,row['id']))
    return True


if __name__ == '__main__':
    key = os.environ['DEKHOCAMPUS_LMS_API_KEY']
    opener = build_opener(NoRedirect())
    with closing(sqlite3.connect(os.environ.get('DATABASE_PATH','/var/lib/getupuni/leads.sqlite3'),timeout=15)) as db:
        db.row_factory = sqlite3.Row
        while True:
            if not deliver(db,key,opener):
                time.sleep(1)
