# Cloudflare Worker deployment

The Workers Builds integration deploys production from `main`. Wrangler builds the static assets before uploading the Worker. Both domain hostnames are Worker Custom Domains.

- `build-static.mjs` publishes only site HTML, JS, CSS and referenced images, plus security headers. PHP, tests, Git metadata, configuration and credentials are not served.
- The booking form submits JSON directly to `POST /api/booking` on the production domain. The Worker validates all fields, checks same-origin requests and a honeypot, bounds request bodies, and uses per-IP and per-location total rate limits.
- `BOOKING_EMAIL` is restricted to the verified Cloudflare Email Routing destination `zayelleventuresltd@gmail.com`. Enquiries are sent as `info@zayelleventures.com` with the visitor's email in Reply-To. No visitor data is stored by the application or logged in the Worker.
- The Worker uses the existing free email-routing destination; no additional mail provider or SMTP password is required. Do not enable a paid plan or change the existing MX records for this feature. GitHub Pages and other static preview origins retain their email-draft behavior.
- The generated security headers enforce same-origin resources, prevent framing, disable unneeded permissions, and enforce HTTPS. The source page remains noindex for static previews. The Cloudflare build enables indexing on the live apex domain; the Worker keeps alternate preview hosts noindex and redirects the www homepage to the preferred canonical URL. The build generates `robots.txt` and an XML sitemap (including event images). Keep the Google Search Console verification meta tag, canonical link, and business JSON-LD in the homepage. Submit `https://zayelleventures.com/sitemap.xml` in Search Console; only add genuinely indexable pages to the sitemap.

## Checks

Run `node --test worker.test.mjs`, `node build-static.mjs`, and `python tests/booking-browser.py` (requires Playwright and Chromium).
After deployment, submit one clearly marked test enquiry on the production website and confirm that it reaches the business Gmail inbox with the expected fields and Reply-To. Verify invalid data, GET requests and off-origin requests are rejected.

