# GetUpUni verification

Updated: 24 December 2026.

## Build and application checks

- 32 public pages, 27 university options and 13 individual Amity campuses.
- 843 local resource/link references checked; 197 catalogue groups and 2,117 entries,
  including entries repeated with campus labels on the combined Amity page.
- No em dashes, external anchor destinations, phone contact links, broken references,
  unresolved brand tokens, reference-site tracking or embedded audio/video in HTML.
- Fourteen backend tests passed: durable first contact, idempotency, same-record
  preferences, required email/consent, field validation, CSRF/origin protection,
  session ownership, protected admin/export, rate limiting, trusted hosts, immediate
  campus/course context, invalid-campus rejection and admin-session revocation.
- Chrome: campus card opens the form on the same URL; initial contact saves before
  preferences; Mohali stays selected; a course shortlist opens the enquiry; saved
  preferences mark the course as shortlisted. Closing and reopening preserve the
  in-page form state. Synthetic local data used for this review.
- Mobile page width checked at 390 CSS pixels without horizontal overflow. Dialog
  bounds and keyboard-accessible close control checked. DSU supplied images load.

## Production checks

- Existing 1 GB Lightsail instance retained, with public static address 52.66.28.228.
- S3 contains all built website pages, images, fonts, graphics, scripts and public data.
  All Block Public Access settings are enabled; encryption/versioning are enabled.
  AWS reports the bucket policy as non-public. Only the Lightsail address can read
  website objects anonymously. Direct reads from outside that address return 403.
- Valid HTTPS certificates are active. S3 origin retrieval works over HTTPS through
  Caddy, and browser requests stay on the GetUpUni domain.
- All 32 public routes tested against the AWS address with the real hostname and
  normal certificate validation. API contact save, idempotent retry, immediate campus
  context, requested admin login, partial-lead visibility, preference update and CSV
  export passed. The exact synthetic production enquiry was then removed.
- Credentials are configured only in private environment files. The requested admin
  email has full enquiry/filter/export access, and old admin sessions are invalidated.
- Authoritative DNS and public resolvers return AWS. The current local resolver still
  caches the earlier apex address; its observed remaining TTL was about three hours.
  The www record already resolves to AWS and is served directly with valid HTTPS.

Google Ads readiness and external prerequisites are recorded in GOOGLE_ADS_READINESS.md.
Image-resolution limitations are recorded in ASSET_SOURCES.md.

- All 169 non-HTML static resources returned HTTP 200 through the S3 origin. Missing/private paths returned 404, and campaign query-string URLs loaded correctly.
- Final live Chrome check: the combined Amity page shows thirteen campus choices; clicking a shortlist opens the initial required-contact form. Live homepage and combined page left open.
