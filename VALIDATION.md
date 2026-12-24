# Validation

## Automated checks

- Static build and local reference check: twenty-seven pages, twenty-two college entries, eight hundred twenty-one local references, one hundred fifty-four programme groups and one thousand fifty-seven catalogue entries.
- No unresolved brand tokens, reference-company branding, phone/WhatsApp contact links, broken local assets, third-party tracking, or embedded audio/video.
- Eleven backend tests pass: initial-save durability across restart; idempotent retry; same-record preferences; required email and consent; validation and size limits; CSRF/origin checks; visitor ownership; contact edits; protected dashboard and safe CSV export; abuse limiting; trusted hosts.
- JavaScript syntax check passes.

## Browser checks

The updated Amity Noida form was tested in Chrome with synthetic details. Initial submission displayed the saved-contact acknowledgement and state/city/course inputs. Preferences saved successfully, and SQLite contained one completed enquiry with the correct college. Browser console had no errors. Initial form has required email, affirmative contact consent and no step count. No horizontal overflow was observed at desktop width.

The prior eleven-page frontend was also checked in Chrome in the earlier local review. Final production and mobile checks are recorded below after deployment.

## Limitations

Course listings and inherited university claims need ongoing editorial maintenance. Google Ads account verification, campaign review and mail delivery to the public support inbox are outside these technical checks. Local backups do not replace independent disaster recovery storage.
