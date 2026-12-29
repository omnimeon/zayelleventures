# Cloudflare Worker deployment

The existing Workers Builds integration deploys the production branch `main`. Wrangler builds the static assets before uploading the Worker. The domain and www hostname are attached as Worker Custom Domains.

- `build-static.mjs` creates a clean `dist/` directory containing only the HTML, client scripts/styles, and images referenced by the site; PHP, Git metadata, tests, config examples, and credentials are not published.
- The Cloudflare build uses the already existing email-draft fallback until an actual email service is configured. The visitor must send the prepared message in their mail client. No messages are sent automatically. The PHP endpoint remains in the repo for historical/alternative hosting, but is not uploaded.
- The generated security headers enforce same-origin resources, prevent framing, disable unneeded permissions, and enforce HTTPS. The site remains noindex pending client approval for public indexing.
- Keep auth tokens in secret storage; never put them in source code or the public build. Do not change MX or other mail records until the email phase.
- Run `node build-static.mjs` locally to inspect the public manifest. Verify the live home page and assets, mobile menu, hero, gallery, booking draft, HTTPS and that former private paths return 404.
