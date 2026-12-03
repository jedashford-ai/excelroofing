# Contact tap tally

The site sends its existing same-origin beacon when a visitor taps either phone link or WhatsApp. Nothing intercepts or changes the actual link. The function stores a separate marker under a UK date and contact method. No phone numbers, message text, IP addresses, source URLs, visitor IDs or cookies are stored in the tally. One person can produce more than one tap. This is all-source tracking, not organic attribution or a count of completed conversations.

- Deploy Previews: open `/.netlify/functions/contact-tap-report` to see the last 35 days of **that deployment's test activity only**, or add `?format=csv` for CSV.
- Live production: eligible writes go to a separate site-wide Netlify Blobs store, `contact-tap-tally-v1`, only on the current published production deploy. They survive subsequent deploys. Historic logs are not imported. Netlify project members with storage access can inspect the store in the dashboard.
- Before publishing, set a random secret of at least 32 characters as a production-only, Functions-scoped Netlify environment variable, `CONTACT_TAP_REPORT_TOKEN`, if a live report export is needed. Send it privately as the Authorization Bearer header to the same report path, optionally adding `?format=csv`. Never include it in URLs or source code. The live report otherwise returns 404.
- Share only aggregate totals externally. If monitoring high volume or adversarial traffic becomes necessary, add suitable rate controls and consider transactional aggregation.

Run `node --test test/contact-tally.test.mjs` and `npm run build`.
