from contextlib import closing
import csv
import json
from unittest.mock import MagicMock
from urllib.error import HTTPError
from backend.lms import deliver
import io
import re
import sqlite3
import tempfile
import unittest
import uuid
from pathlib import Path
from werkzeug.security import generate_password_hash
from backend.app import create_app


class EnquiryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.password_hash=generate_password_hash('test-password-only')

    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.config={'TESTING':True,'SECRET_KEY':'test-session-secret-not-for-production','DATABASE':str(Path(self.tmp.name)/'leads.sqlite3'),'ADMIN_PASSWORD_HASH':self.password_hash,'ADMIN_USER':'owner','SESSION_COOKIE_SECURE':False}
        self.app=create_app(self.config)
        self.client=self.app.test_client()
        self.csrf=self.client.get('/api/session').json['csrfToken']
        self.headers={'Origin':'http://localhost','X-CSRF-Token':self.csrf}
        self.payload={'name':'Test Student','email':'test@example.com','phone':'9999999999','consent':True,'requestKey':str(uuid.uuid4()),'collegeId':'geu','landingPath':'/lp/graphic-era-university-dehradun'}

    def tearDown(self):
        self.tmp.cleanup()

    def create(self,**changes):
        return self.client.post('/api/enquiries',json={**self.payload,**changes},headers=self.headers)

    def test_contact_is_durable_before_preferences(self):
        response=self.create();self.assertEqual(response.status_code,201)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            row=db.execute('SELECT name,email,phone,state,status FROM enquiries').fetchone()
        self.assertEqual(row,('Test Student','test@example.com','9999999999','','contact_saved'))
        restarted=create_app(self.config)
        self.assertEqual(restarted.test_client().get('/api/health').status_code,200)

    def test_retry_does_not_duplicate_and_preferences_update_same_record(self):
        first=self.create();retry=self.create()
        self.assertEqual(first.json['id'],retry.json['id'])
        response=self.client.patch('/api/enquiries/'+first.json['id']+'/preferences',json={'state':'Uttarakhand','city':'Dehradun','course':'B.Tech CSE','collegeId':'geu','campusId':''},headers=self.headers)
        self.assertEqual(response.status_code,200)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM enquiries').fetchone()[0],1)
            self.assertEqual(db.execute('SELECT state,city,course,status FROM enquiries').fetchone(),('Uttarakhand','Dehradun','B.Tech CSE','preferences_saved'))

    def test_campus_and_shortlist_interest_survive_abandonment(self):
        response=self.create(collegeId='amity-all',campusId='amity-mohali',course='B.Tech (Computer Science & Engineering)')
        self.assertEqual(response.status_code,201)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            row=db.execute('SELECT college_id,campus_id,course,state,status FROM enquiries').fetchone()
        self.assertEqual(row,('amity-all','amity-mohali','B.Tech (Computer Science & Engineering)','','contact_saved'))
        self.assertEqual(create_app(self.config).test_client().get('/api/health').status_code,200)

    def test_lms_queues_contact_and_updates_the_same_external_id(self):
        lead = self.create(collegeId='amity-all', campusId='amity-mohali').json['id']
        opener = MagicMock()
        reply = opener.open.return_value.__enter__.return_value
        reply.status, reply.read.return_value = 201, b'{"accepted":true,"lead_id":"receiver-test"}'
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            db.row_factory = sqlite3.Row
            self.assertTrue(deliver(db, 'test-key', opener))
            def payload():
                return json.loads(opener.open.call_args.args[0].data)
            self.assertEqual((payload()['external_id'],payload()['campaign'],payload()['state']),
                             (lead,'amity_mohali1',''))
            self.assertFalse(deliver(db, 'test-key', opener))
            prefs = dict(state='Punjab',city='Mohali',course='BBA',collegeId='amity-all',campusId='amity-mohali')
            self.assertEqual(self.client.patch('/api/enquiries/'+lead+'/preferences',json=prefs,headers=self.headers).status_code,200)
            reply.read.return_value = b'{"accepted":true,"lead_id":"receiver-test","preference_revision":2}'
            self.assertTrue(deliver(db, 'test-key', opener))
            self.assertEqual(payload()['preference_revision'], 2)
            self.assertEqual((payload()['external_id'],payload()['state'],payload()['course']),(lead,'Punjab','BBA'))

    def test_queue_backfills_only_missing_active_enquiries(self):
        first = self.create().json['id']
        second = self.create(requestKey=str(uuid.uuid4())).json['id']
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            db.execute("DELETE FROM lms_delivery")
            db.execute("UPDATE enquiries SET contact_withdrawn_at='withdrawn' WHERE id=?", (second,))
            db.commit()
            create_app(self.config)
            db.execute("UPDATE lms_delivery SET delivered=revision")
            db.commit()
            create_app(self.config)
            self.assertEqual(db.execute("SELECT lead_id,delivered FROM lms_delivery").fetchall(), [(first,1)])

    def test_lms_access_denial_holds_queue(self):
        self.create()
        opener = MagicMock()
        opener.open.side_effect = HTTPError('https://example.com',403,'Forbidden',{},None)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            db.row_factory = sqlite3.Row
            self.assertTrue(deliver(db, 'test-key', opener))
            self.assertFalse(deliver(db, 'test-key', opener))
            self.assertEqual(db.execute('SELECT delivered FROM lms_delivery').fetchone()[0],0)
            self.assertEqual(db.execute('SELECT reason FROM lms_hold').fetchone()[0],'HTTP 403')
            opener.open.assert_called_once()

    def test_mismatched_or_combined_campus_is_rejected(self):
        for college,campus in [('geu','amity-mohali'),('amity-all','amity-all'),('amity-all','invented')]:
            self.assertEqual(self.create(collegeId=college,campusId=campus).status_code,422)

    def test_existing_enquiry_keeps_legacy_scope_after_upgrade(self):
        self.create()
        # Recreate a v1 database in this test's temporary directory.
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            db.execute('DROP TRIGGER lms_withdrawn')
            for col in ['partner_consent','partner_consent_at','partner_withdrawn_at','contact_withdrawn_at']:
                db.execute('ALTER TABLE enquiries DROP COLUMN '+col)
            db.commit()
        create_app(self.config)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            migrated=db.execute('SELECT email,consent_version,partner_consent,partner_consent_at FROM enquiries').fetchone()
        self.assertEqual(migrated,('test@example.com','2026-12-enquiry-v1',0,''))

    def test_direct_notice_saves_without_partner_permission(self):
        version='2026-12-direct-v3'
        self.assertEqual(self.create(consentVersion=version,partnerConsent=True).status_code,422)
        self.assertEqual(self.create(consentVersion=version,consent=False).status_code,422)
        self.assertEqual(self.create(consentVersion=version).status_code,201)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            self.assertEqual(db.execute('SELECT consent_version,partner_consent FROM enquiries').fetchone(),(version,0))

    def test_partner_opt_in_is_explicit_and_versioned(self):
        self.assertEqual(self.create(partnerConsent=True).status_code,422)
        self.assertEqual(self.create(consentVersion='2026-12-guidance-v2',partnerConsent='true').status_code,422)
        first=self.create().json['id']
        second=self.create(requestKey=str(uuid.uuid4()),consentVersion='2026-12-guidance-v2',partnerConsent=False).json['id']
        third=self.create(requestKey=str(uuid.uuid4()),consentVersion='2026-12-guidance-v2',partnerConsent=True).json['id']
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            for lead in [first,second]:
                self.assertEqual(db.execute('SELECT partner_consent,partner_consent_at FROM enquiries WHERE id=?',(lead,)).fetchone(),(0,''))
            approved=db.execute('SELECT partner_consent,partner_consent_at,consent_version FROM enquiries WHERE id=?',(third,)).fetchone()
        self.assertEqual(approved[0],1);self.assertTrue(approved[1]);self.assertEqual(approved[2],'2026-12-guidance-v2')

    def test_withdrawal_is_scoped_and_excluded_from_partner_exports(self):
        lead=self.create(consentVersion='2026-12-guidance-v2',partnerConsent=True).json['id']
        other=self.app.test_client();token=other.get('/api/session').json['csrfToken']
        path='/api/contact-preferences/withdraw'
        self.assertEqual(other.post(path,json={'scope':'all'},headers={'Origin':'http://localhost','X-CSRF-Token':token}).status_code,200)
        login=self.client.post('/admin/login',data={'username':'owner','password':'test-password-only','csrf':self.csrf},headers={'Origin':'http://localhost'})
        self.assertEqual(login.status_code,302)
        self.assertIn('test@example.com',self.client.get('/admin/export.csv?scope=partner').text)
        # Sign-in rotates the session and its anti-CSRF token; test student withdrawal on its own session.
        student=self.app.test_client();token=student.get('/api/session').json['csrfToken'];headers={'Origin':'http://localhost','X-CSRF-Token':token}
        second=student.post('/api/enquiries',json={**self.payload,'email':'second@example.com','consentVersion':'2026-12-guidance-v2','partnerConsent':True},headers=headers).json['id']
        student.post(path,json={'scope':'partners'},headers=headers)
        exported=self.client.get('/admin/export.csv?scope=partner').text
        self.assertIn('test@example.com',exported);self.assertNotIn('second@example.com',exported)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            partner, direct = db.execute('SELECT partner_withdrawn_at,contact_withdrawn_at FROM enquiries WHERE id=?',(second,)).fetchone()
        self.assertTrue(partner);self.assertFalse(direct)
        self.assertEqual(student.post(path,json={'scope':'all'},headers=headers).status_code,200)
        self.assertEqual(student.patch('/api/enquiries/'+second+'/contact',json=self.payload,headers=headers).status_code,404)
        self.assertEqual(student.patch('/api/enquiries/'+second+'/preferences',json={},headers=headers).status_code,404)
        self.assertIn(lead,self.client.get('/admin/export.csv').text)

    def test_admin_session_is_revoked_when_credentials_rotate(self):
        response=self.client.post('/admin/login',data={'username':'owner','password':'test-password-only','csrf':self.csrf},headers={'Origin':'http://localhost'})
        self.assertEqual(response.status_code,302)
        self.assertEqual(self.client.get('/admin').status_code,200)
        self.app.config['ADMIN_AUTH_VERSION']='rotated-credentials'
        self.assertEqual(self.client.get('/admin').status_code,302)
        self.assertEqual(self.client.get('/admin/export.csv').status_code,302)

    def test_email_and_consent_are_required(self):
        response=self.create(email='',consent=False)
        self.assertEqual(response.status_code,422)
        self.assertIn('email',response.json['fields']);self.assertIn('contactConsent',response.json['fields'])
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:self.assertEqual(db.execute('SELECT count(*) FROM enquiries').fetchone()[0],0)

    def test_unknown_college_and_oversized_fields_rejected(self):
        response=self.create(collegeId='invented',name='A'*81)
        self.assertEqual(response.status_code,422)
        self.assertEqual(self.client.post('/api/enquiries',data='x'*9000,content_type='application/json',headers=self.headers).status_code,413)

    def test_cross_origin_and_missing_csrf_are_rejected(self):
        self.assertEqual(self.client.post('/api/enquiries',json=self.payload).status_code,403)
        self.assertEqual(self.client.post('/api/enquiries',json=self.payload,headers={**self.headers,'Origin':'https://other.example'}).status_code,403)

    def test_other_visitor_cannot_modify_lead(self):
        lead=self.create().json['id'];other=self.app.test_client()
        token=other.get('/api/session').json['csrfToken']
        response=other.patch('/api/enquiries/'+lead+'/preferences',json={'state':'Delhi','city':'Delhi','course':'MBA'},headers={'Origin':'http://localhost','X-CSRF-Token':token})
        self.assertEqual(response.status_code,404)

    def test_editing_contact_preserves_id(self):
        lead=self.create().json['id']
        response=self.client.patch('/api/enquiries/'+lead+'/contact',json={**self.payload,'name':'Updated Student'},headers=self.headers)
        self.assertEqual(response.status_code,200)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:self.assertEqual(db.execute('SELECT name FROM enquiries WHERE id=?',(lead,)).fetchone()[0],'Updated Student')

    def test_preferences_validation_preserves_contact(self):
        lead=self.create().json['id']
        response=self.client.patch('/api/enquiries/'+lead+'/preferences',json={'state':'Unknown','city':'','course':''},headers=self.headers)
        self.assertEqual(response.status_code,422)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:self.assertEqual(db.execute('SELECT status FROM enquiries').fetchone()[0],'contact_saved')

    def test_admin_login_and_export_are_protected(self):
        lead=self.create().json['id']
        self.client.patch('/api/enquiries/'+lead+'/preferences',json={'state':'Delhi','city':'Delhi','course':'=SUM(1,2)','collegeId':'geu'},headers=self.headers)
        self.assertEqual(self.client.get('/admin').status_code,302)
        self.assertEqual(self.client.get('/admin/export.csv').status_code,302)
        response=self.client.post('/admin/login',data={'username':'owner','password':'test-password-only','csrf':self.csrf},headers={'Origin':'http://localhost'})
        self.assertEqual(response.status_code,302)
        dashboard=self.client.get('/admin');self.assertEqual(dashboard.status_code,200);self.assertIn(b'Test Student',dashboard.data)
        rows=list(csv.DictReader(io.StringIO(self.client.get('/admin/export.csv').text)))
        self.assertEqual(rows[0]['course'],"'=SUM(1,2)")

    def test_admin_ad_page_inventory_and_lead_deletion(self):
        lead = self.create().json['id']
        delete_url = '/admin/enquiries/' + lead + '/delete'
        self.assertEqual(self.client.get('/admin/landing-pages').status_code, 302)
        self.assertEqual(self.client.post(delete_url, data={'confirm': 'DELETE', 'csrf': self.csrf}, headers={'Origin': 'http://localhost'}).status_code, 302)
        self.assertEqual(self.client.post('/admin/login', data={'username': 'owner', 'password': 'test-password-only', 'csrf': self.csrf}, headers={'Origin': 'http://localhost'}).status_code, 302)
        inventory = self.client.get('/admin/landing-pages')
        self.assertEqual(inventory.status_code, 200)
        self.assertIn(b'32 live ad pages', inventory.data)
        self.assertIn(b'https://getupuni.in/lp/graphic-era-university-dehradun', inventory.data)
        self.assertIn(b'https://getupuni.in/lp/upes-dehradun', inventory.data)
        self.assertIn(b'https://getupuni.in/lp/upes-2027', inventory.data)
        self.assertIn(b'https://getupuni.in/lp/graphic-era-2027', inventory.data)
        self.assertNotIn(b'/lp/graphic-era-university-geu', inventory.data)
        dashboard = self.client.get('/admin')
        self.assertIn(delete_url.encode(), dashboard.data)
        self.assertIn(b'/admin/landing-pages', dashboard.data)
        fresh_csrf = self.client.get('/api/session').json['csrfToken']
        self.assertEqual(self.client.post(delete_url, data={'confirm': 'DELETE', 'csrf': fresh_csrf}).status_code, 403)
        self.assertEqual(self.client.post(delete_url, data={'confirm': 'no', 'csrf': fresh_csrf}, headers={'Origin': 'http://localhost'}).status_code, 400)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM enquiries').fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT count(*) FROM lms_delivery').fetchone()[0], 1)
        self.assertEqual(self.client.post(delete_url, data={'confirm': 'DELETE', 'csrf': fresh_csrf}, headers={'Origin': 'http://localhost'}).status_code, 302)
        with closing(sqlite3.connect(self.config['DATABASE'])) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM enquiries').fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT count(*) FROM lms_delivery').fetchone()[0], 0)
        self.assertEqual(self.client.post(delete_url, data={'confirm': 'DELETE', 'csrf': fresh_csrf}, headers={'Origin': 'http://localhost'}).status_code, 404)

    def test_abuse_limit_and_honeypot(self):
        self.assertEqual(self.create(website='spam.example').status_code,422)
        for _ in range(8):self.assertEqual(self.create(requestKey=str(uuid.uuid4())).status_code,201)
        self.assertEqual(self.create(requestKey=str(uuid.uuid4())).status_code,429)

    def test_untrusted_host_is_rejected(self):
        self.assertEqual(self.client.get('/api/health',headers={'Host':'other.example'}).status_code,400)


if __name__=='__main__':unittest.main()
