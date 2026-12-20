# Deployment

This guide covers deploying the Worker, its KV namespaces, and the optional hosted pages. For local development, see [development.md](development.md). For every configuration option, see [configuration.md](configuration.md).

## How the Worker serves the app

The product UI is React source in `frontend/`, compiled to `frontend/dist`, and served by the Worker through its `ASSETS` binding. Worker routing and APIs remain in `src/`. The build also bundles the documentation landing page, usage guide, and API reference from `docs/`, so production documentation does not depend on a separate Pages hostname.

`pnpm dev`, `pnpm preview:be`, and `pnpm run deploy` build `frontend/dist` before running `cf`. The production Worker serves the UI at `GET /shorten`, the bundled documentation landing page at `GET /`, the usage guide at `GET /about`, and the API reference at `GET /api/`. Shortening requests stay at `POST /`, and protected settings APIs stay under `/settings/api/*`.

Production should use a custom hostname and set `workers_dev = false`. Keep `PATTERN_SECRET`, `FLAGSHIP_API_TOKEN`, and provider credentials in `.env` (gitignored) and on the Worker, and keep `CLOUDFLARE_API_TOKEN` in GitHub secrets for CI. Never put them in Vite metadata or tracked configuration. `FRONTEND_URL` and `FRONTEND_PAGES_BASE` are only needed for separately hosted legacy error/interstitial pages.

Deploys are split. `pnpm run deploy` runs on your machine. It reads `.env` (`PATTERN_SECRET`, `SPECIAL_REDIRECT_RULES`, `FLAGSHIP_APP_ID`, `CLOUDFLARE_ACCOUNT_ID`, `FLAGSHIP_API_TOKEN`, `FRONTEND_HOME_PATH`, and `SHORTEN_API_PATH` when set), sends them to the Worker as secrets, and deploys the full configuration. The Worker keeps its secrets between deploys.

## Prerequisites

- A Cloudflare account with Workers; the Deploy to Cloudflare button provisions the required KV namespace
- A GitHub or GitLab account to receive the repository created by the Deploy to Cloudflare button
- A Cloudflare Pages project only if you want a standalone documentation site in addition to the Worker-hosted pages
- Node.js 24 or newer and pnpm 10.22.0 for manual deployment

## Deploy with Cloudflare (recommended)

1. Click the **Deploy to Cloudflare** button near the top of the README.
2. Connect your Cloudflare and GitHub or GitLab accounts, then choose the destination repository and Worker name.
3. Confirm the `LINKS` KV binding. Cloudflare provisions the namespace and deploys the Worker from the `main` branch.

The button deploys the Worker; it does not publish `docs/`. Connect the created repository to Cloudflare Pages, leave the build command blank, and set the output directory to `docs`. The React product UI is built into `frontend/dist` and served by the Worker through `ASSETS`; use the Worker deployment workflow or `pnpm run deploy` to build and deploy those assets.

## Manual Worker deployment

Clone the repository and install the pinned dependencies:

```bash
git clone https://github.com/dytsou/shorten-url.git
cd shorten-url
corepack enable
pnpm install
```

The Worker serves the product UI from `ASSETS`. To deploy manually, install dependencies, set the values in `.env`, then build and deploy:

```bash
pnpm install --frozen-lockfile --ignore-scripts
cp .env.example .env
# Edit SPECIAL_REDIRECT_RULES in .env; keep one [path, URL] rule per line.
pnpm build
pnpm exec cf auth login
pnpm run deploy
```

`pnpm run deploy` reads `.env` and sends the values to the Worker, which keeps them as secrets.

Create the `LINKS` and `TOKENS` namespaces with `pnpm exec cf kv namespaces create LINKS` and `pnpm exec cf kv namespaces create TOKENS`, then set their IDs in `cloudflare.config.ts` before deploying.

## Optional: publish documentation to Cloudflare Pages

The `docs/` directory contains the API reference and documentation. To create a Pages site, connect your repository, set the production branch to the branch containing your documentation, leave the build command blank, and use `docs` as the output directory.

The production Worker already serves `docs/index.html`, `/about`, and `/api/` from its `ASSETS` binding. Publishing `docs/` to Pages is optional and provides a standalone copy; the Worker does not fetch its homepage from Pages.

## Custom domain

1. Add a custom domain to the Cloudflare Worker.
2. If you use separately hosted error or interstitial pages, set `frontend.url` and `frontend.pagesBase` to their origin.

The Worker returns short URLs using the request's origin, so configure its public domain in Cloudflare separately from `frontend.url`.

## Google Safe Browsing

1. Get an API key from [Google Cloud Console](https://developers.google.com/safe-browsing/v4/get-started)
2. Store it as a Worker secret:

```bash
pnpm exec cf workers secrets update SAFE_BROWSING_API_KEY
```

The Worker reads this secret at runtime. The key is not stored in `config/config.ts`.

## Security considerations

- Keep API keys out of version control; store them as Worker secrets
- Issue member tokens with the narrowest grants you need, and revoke them on `/admin/manage/` when they are no longer used
- The Worker has no built-in per-IP rate limit or blocked-domain list
- Consider enabling Google Safe Browsing for redirect destinations
- Regularly monitor your KV storage usage

## Deployment checklist

- [ ] Set `PATTERN_SECRET`, `SPECIAL_REDIRECT_RULES`, `FLAGSHIP_APP_ID`, and `CLOUDFLARE_ACCOUNT_ID` in `.env`, then run `pnpm run deploy`
- [ ] Build the React frontend into `frontend/dist`
- [ ] Deployed `docs/` to Cloudflare Pages
- [ ] Created Cloudflare KV namespace
- [ ] Configured `cloudflare.config.ts` with correct KV namespace IDs
- [ ] Set `PATTERN_SECRET` and create the first owner token
- [ ] Deployed the Worker using `pnpm run deploy`
- [ ] Tested URL shortening at `POST /`
- [ ] Verified copy-to-clipboard feature works
- [ ] Tested custom error pages (404, security warnings)
- [ ] (Optional) Configured custom domain
- [ ] (Optional) Added Google Safe Browsing API key
