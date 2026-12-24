# Validation

## Automated checks

- Static build and local reference check: twenty-seven pages, twenty-two college entries, eight hundred twenty local references, one hundred sixty-one programme/campus groups and one thousand five hundred forty-five catalogue entries, including the campus-labelled entries repeated on the combined Amity comparison page.
- No unresolved brand tokens, reference-company branding, phone/WhatsApp contact links, broken local assets, third-party tracking, or embedded audio/video.
- Eleven backend tests pass: initial-save durability across restart; idempotent retry; same-record preferences; required email and consent; validation and size limits; CSRF/origin checks; visitor ownership; contact edits; protected dashboard and safe CSV export; abuse limiting; trusted hosts.
- JavaScript syntax check passes. All thirty-six selectable states were checked against backend preference validation, including Ladakh and Puducherry.

## Browser checks

The updated Amity Noida form was tested in Chrome with synthetic details. Initial submission displayed the saved-contact acknowledgement and state/city/course inputs. Preferences saved successfully, and SQLite contained one completed enquiry with the correct college. Browser console had no errors. Initial form has required email, affirmative contact consent and no step count. No horizontal overflow was observed at desktop width.

All eight separate Amity pages, DSU, Apex and Graphic Era were checked at a 360 CSS-pixel width with no horizontal overflow or broken loaded images. The combined Amity page was checked at 390 pixels, including its eight campus links, navigation and preferred-campus enquiry field. Viewport overrides were reset afterwards.

The prior eleven-page frontend was also checked in Chrome in the earlier local review. Final production checks are recorded below after deployment.

## Limitations

Course listings and inherited university claims need ongoing editorial maintenance. Google Ads account verification, campaign review and mail delivery to the public support inbox are outside these technical checks. Local backups do not replace independent disaster recovery storage.

## Production verification

- Hostinger apex and www A records now point to the attached AWS static address, with a five-minute TTL. Original records were both 185.158.133.1 with a four-hour TTL. Mail, verification and other DNS records were preserved.
- Let’s Encrypt certificates are active for both hostnames. HTTP redirects to HTTPS; www redirects to the apex domain.
- All twenty-seven public pages returned successfully through verified HTTPS on the AWS address.
- A synthetic contact enquiry appeared in the protected dashboard before preferences were submitted. Preferences updated the same ID; CSV export contained the campus and preferences. The completed lead survived a service restart and release update. Only that synthetic test enquiry was then removed.
- Caddy, the application and the maintenance timer are active. The first backup completed. Database directory permission is 0700; database and production environment files are 0600.
- The GitHub repository is private. Production secrets, keys, databases, sessions and credentials are excluded from source and archives.
- The local network/Chrome resolver still returned the previous host immediately after the switch, although authoritative DNS and public resolvers returned AWS. Allow the previous DNS cache to expire. Chrome’s internal cache settings could not be accessed by browser automation; the updated local previews remain open for immediate review.
