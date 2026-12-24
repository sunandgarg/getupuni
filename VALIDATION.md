# GetUpUni release verification

## Website and enquiry flow

- The static build checks 35 public pages with 28 college and campus entries, 200 catalogue groups and 2,132 course entries. The combined Amity catalogue includes repeated campus-specific entries. All 1,017 tested local link and resource references resolve in the favicon release.
- A mobile Chrome check at 390 CSS pixels followed a homepage college card to Amity Noida. The page opened without a lead dialog. The mobile dock exposed the configured Call and WhatsApp destinations and the local enquiry action.
- The course grid showed four cards. Paging, expansion, collapse and search worked. Selecting Shortlist opened the enquiry, and the saved state appeared after submission. The combined Amity campus choice opened its enquiry. The DSU emblem and UID logo loaded and the UID layout fit the viewport.
- Seventeen backend tests cover current and legacy permissions, initial persistence, updates, retries, access controls, campus selection and exports. A v1 database with an existing enquiry migrated with zero partner permission.
- A synthetic production enquiry was visible to the administrator immediately after first submission. Study preferences updated the same ID. The opted-in record appeared in the partner export and disappeared on partner withdrawal. The all-contact withdrawal was recorded. The exact synthetic record was verified and removed.
- Each public page has an independent-operator disclaimer. Every form has a preselected reply option, age confirmation, links to Privacy and Terms and an explicit submit button. Privacy choices, terms, disclaimers and fees are readable independently.

## Hosting

Both getupuni.in and www.getupuni.in resolve to the Lightsail static address and serve the website with valid HTTPS. The backend runs on the existing Mumbai instance with 1 GB RAM. The private S3 bucket stores the complete public release. Caddy serves compressed static files from a verified copy in RAM with an S3 fallback. Enquiry and admin responses use no-store.

Raw browser measurements and the test method are summarized in `PERFORMANCE-AUDIT-REPORT.md` and `SUMMARY.json`. The Google Ads assessment and outstanding advertiser-side checks are in `GOOGLE_ADS_READINESS.md`.

The preceding performance release verified all 35 routes on both hostnames and all 509 of its static resources against their expected byte sizes. Missing and private paths returned HTTP 404. That release contained 545 public-site files. The active cache is on tmpfs and its restore service is enabled for the next boot.


## Favicon and header update

All 35 public pages have distinct square PNGs, a matching multi-resolution ICO, an Apple touch icon, Android home-screen artwork, a manifest and a 1200 by 630 social image. The two domain homepages use the same GetUpUni search identity. College headers and college sharing images show the university mark followed by “via GetUpUni”. Local Chrome checks covered all 28 college headers at 320 CSS pixels and representative layouts at 390 and 1280 pixels. The label and both marks fit next to the navigation controls. Google chooses the icon and recrawl timing for its own search results.

On both getupuni.in and www.getupuni.in, all linked icon files, manifests and sharing images matched the local release and the expected content types. The public homepage icon was accessible with a Googlebot-Image user agent. The admin sign-in and 404 documents also referenced the GetUpUni site icon.

After the favicon deployment, cold mobile Chrome spot checks recorded largest contentful paint of 388 ms for Graphic Era, 232 ms for Amity Noida and 320 ms for UID on the test connection. All 755 static release objects were present in private S3.
