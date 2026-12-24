# GetUpUni

A reusable admissions frontend and enquiry backend for **https://getupuni.in**, served through one AWS Lightsail instance with website files stored in Amazon S3. Source is kept in the private GitHub repository `sunandgarg/getupuni`.

The site includes the homepage, twenty-two college/campus pages and four supporting pages. New pages cover all eight requested Amity campuses, a combined Amity page, Dayananda Sagar University Bengaluru and Apex University Jaipur. The existing Graphic Era and other college pages remain available.

## Enquiry flow

The first form requires name, mobile number, email and affirmative contact consent. It has no step counter. Submission commits those details to SQLite before asking for state, city and course. The preferences update the same enquiry; leaving the page after the first submission retains the initial lead. Nothing is transmitted while typing. The combined Amity page also offers campus selection.

Use `/admin` to view both contact-only and completed enquiries, filter by college/status and export CSV. Credentials are kept separately from this repository. CSV export is limited to the most recent ten thousand matching records. Student details and credentials are never part of the static frontend or source repository.

## Local development

The frontend requires Node.js 20 or newer and has no npm dependencies:

```sh
npm run dev
```

Open http://localhost:4173. The local server proxies `/api/` and `/admin` to the backend on localhost:8000. Refresh after source changes. Do not run a separate build while the watcher is rebuilding.

Backend setup requires Python 3.10 or newer:

```sh
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
```

Configure `SESSION_SECRET`, `ADMIN_USER`, `ADMIN_PASSWORD_HASH`, `ADMIN_AUTH_VERSION`, `DATABASE_PATH`, `ALLOWED_HOSTS` and `APP_ENV`; see `.env.example`. Generate the password hash with `werkzeug.security.generate_password_hash`. Use a private local database path, `APP_ENV=development`, `TRUST_PROXY=0`, and `ALLOWED_HOSTS=localhost,127.0.0.1` for local work. Never source a hash-containing environment file in a shell; load it with a configuration parser or systemd.

```sh
.venv/bin/gunicorn --bind 127.0.0.1:8000 --workers 1 --threads 4 'backend.app:create_app()'
npm run check
.venv/bin/python -m unittest backend.test_app -v
```

## Production

- AWS region: Mumbai (`ap-south-1`). Instance: `getupuni-web-1gb`.
- Plan: Linux `micro_3_1`, one GB RAM, public IPv4, forty GB disk; US$7/month base price before tax and extras.
- Static IP: `52.66.28.228`. Hostinger remains the authoritative DNS provider.
- Caddy terminates HTTPS, retrieves website files from the restricted S3 origin and proxies the backend on loopback. No website images are needed on the active Lightsail release.
- Gunicorn runs as an unprivileged service with one worker and four threads. SQLite uses WAL and a private data directory.
- Persistent database: `/var/lib/getupuni/leads.sqlite3`. Environment: `/etc/getupuni.env`, root-readable only.
- `getupuni.service` restarts automatically. `getupuni-maintenance.timer` runs daily backups and retention.
- Enquiries expire after ninety days without an update. Seven days of local backups are retained. These backups are on the same instance and do not protect against complete instance loss; independent backup storage is not configured.
- SSH is restricted by the Lightsail firewall to the deployment connection's address. Web ports are public. No managed database, CDN or load balancer is provisioned.

Build locally with `node scripts/check.mjs`, publish the static site with `python3 deploy/publish-site.py --profile YOUR_PROFILE`, then package `backend`, `public/data`, `deploy` and `dist/404.html` and upload the release archive. `deploy/bootstrap.sh` prepares a fresh Ubuntu server; `deploy/install-release.sh` installs a release and restarts services. The production environment file must be supplied separately. Keep the deployment SSH key private. Do not rerun bootstrap for a routine content update.

## Brand configuration

`site.config.json` controls brand, legal name, domain, logo and support email. Page templates use shared tokens. The supplied GetUpUni logo remains intact and is framed using CSS. Phone and WhatsApp contact numbers are not published. Student mobile input remains part of the enquiry form.

The present backend serves GetUpUni. Additional brands can use the same server and application, but must receive explicit host/tenant configuration, privacy information and routing before launch; simply copying the files does not establish tenant isolation.

## Main files

| Path | Purpose |
| --- | --- |
| `src/pages/` | Page templates |
| `public/app.js` | Enquiry flow, course finder, navigation and gallery interactions |
| `public/styles.css` | Shared styling and responsive campus layouts |
| `public/data/` | Colleges, courses and city suggestions |
| `backend/app.py` | Enquiry API and protected lead dashboard |
| `backend/maintenance.py` | Database backup and retention |
| `deploy/` | Caddy and systemd configuration |
| `scripts/` | Static build, preview and link checks |

## Content and advertising

The base visual design and some college information follow the requested reference. New Amity programme lists were checked against official campus catalogues; their on-page lists are selected options, not a promise of current availability. DSU and Apex pages use selected official programme information. Institution names, wordmarks and photographs remain third-party material; the site identifies GetUpUni as independent and does not assert a partnership.

No audio, video, advertising tags or analytics trackers are embedded. Public support/privacy email: info@getupuni.in. Mail delivery to that inbox is not tested by this deployment. See `GOOGLE_ADS_READINESS.md` for remaining advertiser/content verification requirements; website deployment does not guarantee Google Ads approval.


## Conversion actions and campus coverage

The combined Amity University page covers thirteen Indian campuses. Each also has an
individual campaign URL. Campus cards, course names, fees and enquiry actions open the
same-page lead dialog. Shortlisting requires an explicit contact submission before it
is shown as saved. The selected campus and course are stored with the initial contact
record, even when the visitor leaves before adding their state and city. No contact
details are sent while the visitor merely types. Legal, contact and informational
navigation remains usable. There are no outgoing website links or phone contact links.

## S3 website storage

The bucket and active release are recorded in `deploy/s3-current.json`. All built HTML,
images, logos, fonts, styles, scripts and public data are stored beneath the versioned
`site/RELEASE/` prefix. The Lightsail server requests these objects over HTTPS; the
browser remains on getupuni.in. All four S3 Block Public Access controls are enabled.
A narrowly scoped bucket policy permits read-only access to `site/*` from the
Lightsail static address only. Anonymous requests from other addresses are denied.
No persistent S3 access key is installed on the server. Cookies, authorization,
CSRF tokens and query strings are removed from requests to the static origin.

S3 encryption and versioning are enabled; noncurrent object versions expire after
thirty days. Private source and backend archives use `private/releases/`, outside the
Lightsail website read grant. They contain no environment files, passwords, lead data
or deployment keys. The live SQLite database remains private on Lightsail. S3 request,
storage and transfer charges are additional to the existing instance charge.

If the Lightsail static address changes, update the restricted bucket policy before
switching traffic. S3 is an origin dependency; the installer validates the configuration
and rolls back if activation checks fail. See `VALIDATION.md` for deployment evidence.
