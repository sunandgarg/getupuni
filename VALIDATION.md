# GetUpUni release verification

## Website and enquiry flow

- The static build checks 35 public pages with 28 college and campus entries, 200 catalogue groups and 2,132 course entries. The combined Amity catalogue includes repeated campus-specific entries. All 912 tested local link and resource references resolve.
- A mobile Chrome check at 390 CSS pixels followed a homepage college card to Amity Noida. The page opened without a lead dialog. The mobile dock exposed the configured Call and WhatsApp destinations and the local enquiry action.
- The course grid showed four cards. Paging, expansion, collapse and search worked. Selecting Shortlist opened the enquiry, and the saved state appeared after submission. The combined Amity campus choice opened its enquiry. The DSU emblem and UID logo loaded and the UID layout fit the viewport.
- Seventeen backend tests cover current and legacy permissions, initial persistence, updates, retries, access controls, campus selection and exports. A v1 database with an existing enquiry migrated with zero partner permission.
- A synthetic production enquiry was visible to the administrator immediately after first submission. Study preferences updated the same ID. The opted-in record appeared in the partner export and disappeared on partner withdrawal. The all-contact withdrawal was recorded. The exact synthetic record was verified and removed.
- Each public page has an independent-operator disclaimer. Every form has a preselected reply option, an initially empty partner-sharing option and an explicit submit button. Privacy choices, terms, disclaimers and fees are readable independently.

## Hosting

Both getupuni.in and www.getupuni.in resolve to the Lightsail static address and serve the website with valid HTTPS. The backend runs on the existing Mumbai instance with 1 GB RAM. The private S3 bucket stores the complete public release. Caddy serves compressed static files from a verified copy in RAM with an S3 fallback. Enquiry and admin responses use no-store.

Raw browser measurements and the test method are summarized in `PERFORMANCE-AUDIT-REPORT.md` and `SUMMARY.json`. The Google Ads assessment and outstanding advertiser-side checks are in `GOOGLE_ADS_READINESS.md`.

The final online check verified all 35 routes on both hostnames and all 509 static resources against their expected byte sizes. Missing and private paths returned HTTP 404. The private S3 release holds 545 public-site files. The active cache is on tmpfs and its restore service is enabled for the next boot.
