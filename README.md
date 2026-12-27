# GetUpUni

A reusable admissions frontend and enquiry backend for **https://getupuni.in**, served through one AWS Lightsail instance with website files stored in Amazon S3. Source is kept in the private GitHub repository `sunandgarg/getupuni`.

The public site contains 29 college and campus ad landing pages under `/lp/`, an original UPES page, 11 shorter public college guides at root URLs, a college homepage and supporting pages. The homepage links to the public guides. The combined Amity ad landing page accepts enquiries for all thirteen listed campuses.

## Enquiry flow

The first submission saves name, mobile number, email and the selected college, campus or course. The reply option is preselected and the visitor explicitly chooses “Agree and request guidance”. The same checkbox confirms age 18 or older and acceptance of the linked Privacy Policy and Terms of Use. New enquiries record the direct-reply notice and no partner opt-in. Preferences for state, city and course update the same record after the initial save.

The private dashboard at `/admin` shows contact-only and completed enquiries, provides deliberate lead deletion, and links to `/admin/landing-pages` for the live ad page inventory. Deletion removes a GetUpUni record and its pending LMS delivery; a copy already delivered to the LMS must be managed there separately. Use the internal CSV for authorized operations. The separate partner CSV includes active partner opt-ins and can be filtered by college and status. A student can withdraw partner or all contact permission at `/privacy-policy#choices` in the original session. Staff can record verified requests from other sessions in the individual enquiry details. When a partner has already received a lead, the operator maintains a recipient record and passes withdrawals to that partner. This application does not automatically send calls, SMS, WhatsApp messages or partner exports.

## Local development

The frontend build and preview use Node.js 20 or newer. Image preparation uses the optional Sharp development dependency.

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
- Caddy serves the S3 release from a read-only public-file cache in RAM, with precompressed Brotli and gzip. A cache miss falls back to private S3 over HTTPS. API and admin routes go directly to Gunicorn and are marked no-store.
- Gunicorn runs as an unprivileged service with one worker and four threads. SQLite uses WAL and a private data directory.
- Persistent database: `/var/lib/getupuni/leads.sqlite3`. Environment: `/etc/getupuni.env`, root-readable only.
- `getupuni.service` restarts automatically. `getupuni-maintenance.timer` runs daily backups and retention.
- Enquiries expire after ninety days without an update. Seven days of local backups are retained. These backups are on the same instance and do not protect against complete instance loss; independent backup storage is not configured.
- SSH is restricted by the Lightsail firewall to the deployment connection's address. Web ports are public. No managed database, CDN or load balancer is provisioned.

Build locally with `node scripts/check.mjs`, make the AWS CLI and Brotli CLI available, publish the static site with `python3 deploy/publish-site.py --profile YOUR_PROFILE`, then package `backend`, `public/data`, `deploy` and `dist/404.html` and upload the release archive. `deploy/bootstrap.sh` prepares a fresh Ubuntu server; `deploy/install-release.sh` installs a release and restarts services. The production environment file must be supplied separately. Keep the deployment SSH key private. Do not rerun bootstrap for a routine content update.

## Brand configuration

`site.config.json` sets the brand, operator, domain, logo and support email. `src/lp-contact.json` sets the number used by the Call and WhatsApp actions on campaign pages. Their mobile contact dock appears once the hero has scrolled out of view; WhatsApp opens with a college-specific enquiry, and Enquire opens the on-site form. Branded source images are preserved alongside responsive renditions.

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
navigation remains usable. On campaign pages, the mobile dock offers the configured telephone and WhatsApp destinations after the hero. College navigation and policies stay on this website.

## S3 website storage

The bucket and active release are recorded in `deploy/s3-current.json`. All built HTML,
images, logos, fonts, styles, scripts and public data are stored beneath the versioned
`site/RELEASE/` prefix. Lightsail verifies the S3 recovery bundle at deployment and boot, then serves its public files from `/run/getupuni-site`. Cache misses are read from the same S3 release over HTTPS. All four S3 Block Public Access controls are enabled.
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


## Favicons and shared links

The homepage uses the orange arrow-U from the GetUpUni artwork. Each public page has a stable PNG favicon, a multi-size ICO, an Apple touch icon and a web manifest. College pages use institution emblems and Amity campus tabs include a short campus label. The college header and social image identify the page as provided via GetUpUni. Private admin pages and the missing-page response use the site icon.

After updating logo artwork, run `npm ci --include=dev`, `npm run icons` and `npm run check`. Icon crops and campus labels are in `src/icon-artwork.json`. The generated images are committed so ordinary builds and the production server can use them directly.

Google uses the homepage favicon for the hostname and chooses when it appears in search. [Google Search favicon documentation](https://developers.google.com/search/docs/appearance/favicon-in-search)

### CloudFront campus trial

The distribution request in `deploy/cloudfront-trial.json` uses the existing `getupuni.in` Lightsail origin over HTTPS. Public campus HTML advertises a five-minute shared cache lifetime. The distribution caches campus routes and public assets. Its default behavior disables caching and forwards the viewer host, cookies, and request headers for same-origin API and admin operations.

AWS requires account verification before creating this distribution. Once approved, use the generated CloudFront hostname for public-page benchmarks. Before directing production visitors to CloudFront, attach a validated certificate and an alias for the viewer hostname, verify session and enquiry handling there, and check cache hits on the public pages. Keep the apex pointed at Lightsail while it is the configured origin. An apex cutover requires a separate origin hostname first.

### Internal LMS delivery

New enquiries and subsequent contact or preference changes are queued in SQLite in the same transaction as the local save. A single systemd worker sends the latest revision to DekhoCampus using the database enquiry ID as the external ID. An interrupted delivery can be retried with the same ID. Source and medium are DGG27. The selected campus takes priority over the college for campaign attribution.

Provision `DEKHOCAMPUS_LMS_API_KEY` in the root-owned, mode 0600 file `/etc/getupuni-lms.env` on Lightsail. The service reads it at startup. The public build has no access to this file. Inspect `lms_delivery` for pending and acknowledged revisions. An authentication or access-denied response puts delivery on hold while new enquiries continue to queue. Once the receiving administrator confirms access, clear the single row in `lms_hold` to resume. Check acknowledgement and downstream updates before treating a queued lead as delivered.
