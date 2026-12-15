# URL Shortener

A URL shortener built with Cloudflare Workers, Cloudflare KV, and a responsive React interface. On the production branch, the Worker serves the product UI at `/shorten`, keeps shortening APIs at the root, and serves its bundled documentation at `/` and `/about`. The API reference is bundled into Worker assets and served at `/api/`.

[![Built with Cloudflare](https://workers.cloudflare.com/built-with-cloudflare.svg)](https://cloudflare.com)
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/dytsou/shorten-url)

## Features

- **URL Shortening**: Create short links stored in Cloudflare KV and redirect with HTTP 302
- **Custom Slugs**: Optionally choose a slug using letters, numbers, hyphens, or underscores
- **Access Tokens**: Shortening and the settings API require a personal access token from `@dytsou/pattern`
- **Responsive Design**: Worker-hosted React interface supports desktop and mobile screens
- **Flagship Controls**: Shorten and protected Flagship views share one interface
- **Unique Links**: Optionally reuse the same short key when the destination URL already exists
- **URL Safety**: Validate submitted URLs and optionally check redirect destinations with Google Safe Browsing
- **Copy Support**: Copy shortened URLs with a manual-selection fallback
- **Hosted Error Pages**: Configure external 404, error, Safe Browsing warning, and no-referrer pages
- **API Documentation**: Static Swagger UI with an OpenAPI 3.1 specification
- **Worker Observability**: Structured logs and traces are supported

The Worker does not implement click analytics, per-IP rate limiting, or blocked-domain lists. The similarly named settings in `config/config.js` are not used by the current Worker.

## Quick Start

### Worker-hosted React frontend

The product UI is React source in `frontend/`, compiled to `frontend/dist`, and served by the Worker through its `ASSETS` binding. Worker routing and APIs remain in `src/`. The build also bundles the documentation landing page, usage guide, and API reference from `docs/`, so production documentation does not depend on a separate Pages hostname.

For a clean local setup, install both declared packages and use the root commands:

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm --dir frontend install --frozen-lockfile --ignore-scripts
pnpm build
pnpm dev
```

`pnpm dev`, `pnpm preview`, and `pnpm run deploy` build `frontend/dist` before running `cf`. The production Worker serves the UI at `GET /shorten`, the bundled documentation landing page at `GET /`, the usage guide at `GET /about`, and the API reference at `GET /api/`. Shortening requests stay at `POST /`, and protected settings APIs stay under `/settings/api/*`.

Production should use a custom hostname and set `workers_dev = false`. Keep `PATTERN_SECRET`, `FLAGSHIP_API_TOKEN`, and provider credentials in `.env` (gitignored) and on the Worker, and keep `CLOUDFLARE_API_TOKEN` in GitHub secrets for CI. Never put them in Vite metadata or tracked configuration. `FRONTEND_URL` and `FRONTEND_PAGES_BASE` are only needed for separately hosted legacy error/interstitial pages.

Deploys are split. `pnpm run deploy` runs on your machine. It reads `.env` (`PATTERN_SECRET`, `SPECIAL_REDIRECT_RULES`, `FLAGSHIP_APP_ID`, `CLOUDFLARE_ACCOUNT_ID`, `FLAGSHIP_API_TOKEN`, and `FRONTEND_HOME_PATH` when set), sends them to the Worker as secrets, and deploys the full configuration. The GitHub Actions workflow runs `pnpm run deploy:ci`, which only uploads code. It needs only the `CLOUDFLARE_API_TOKEN` secret, and the Worker keeps its values.

### Prerequisites

- A Cloudflare account with Workers; the Deploy to Cloudflare button provisions the required KV namespace
- A GitHub or GitLab account to receive the repository created by the Deploy to Cloudflare button
- A Cloudflare Pages project only if you want a standalone documentation site in addition to the Worker-hosted pages
- Node.js 24 or newer and pnpm 10.22.0 for manual deployment

### 1. Deploy with Cloudflare (Recommended)

1. Click the **Deploy to Cloudflare** button near the top of this README.
2. Connect your Cloudflare and GitHub or GitLab accounts, then choose the destination repository and Worker name.
3. Confirm the `LINKS` KV binding. Cloudflare provisions the namespace and deploys the Worker from the `main` branch.

The button deploys the Worker; it does not publish `docs/`. Connect the created repository to Cloudflare Pages, leave the build command blank, and set the output directory to `docs`. The React product UI is built into `frontend/dist` and served by the Worker through `ASSETS`; use the Worker deployment workflow or `pnpm run deploy` to build and deploy those assets.

### 2. Alternative: Manual Worker Deployment

Clone the repository and install the pinned dependencies:

```bash
git clone https://github.com/dytsou/shorten-url.git
cd shorten-url
corepack enable
pnpm install
```

The Worker serves the product UI from `ASSETS`. To deploy manually, install both packages, set the values in `.env`, then build and deploy:

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm --dir frontend install --frozen-lockfile --ignore-scripts
cp .env.example .env
# Edit SPECIAL_REDIRECT_RULES in .env; keep one [path, URL] rule per line.
pnpm build
pnpm exec cf auth login
pnpm run deploy
```

`pnpm run deploy` reads `.env` and sends the values to the Worker, which keeps them as secrets. The GitHub Actions workflow runs `pnpm run deploy:ci`, which only uploads code and keeps the Worker's values.

Create the `LINKS` and `TOKENS` namespaces with `pnpm exec cf kv namespaces create LINKS` and `pnpm exec cf kv namespaces create TOKENS`, then set their IDs in `cloudflare.config.ts` before deploying.

### 3. Optional: Publish Documentation to Cloudflare Pages

The `docs/` directory contains the API reference and documentation. To create a Pages site, connect your repository, set the production branch to the branch containing your documentation, leave the build command blank, and use `docs` as the output directory.

The production Worker already serves `docs/index.html`, `/about`, and `/api/` from its `ASSETS` binding. Publishing `docs/` to Pages is optional and provides a standalone copy; the Worker does not fetch its homepage from Pages.

For custom error and interstitial pages, set `frontend.pagesBase` to the directory containing those files.

The Worker returns short URLs using the request's origin, so configure its public domain in Cloudflare separately from `frontend.url`.

## 🔀 Short link routing

`POST /` can create three kinds of short links:

- **Single** (`mode: "single"`, the default): `url` is the destination. It has no fallback.
- **A/B split** (`mode: "ab"`): `variants` is a list of `{url, weight, enabled}` objects. Weights are whole numbers from 1 to 100, and the enabled variants must add up to 100 or less. A visitor keeps the same destination through a `shorten_url_visitor` cookie. The `fallback` URL is required. It takes the weight the enabled variants leave unused, and every visitor while the A/B test switch is off. A variant with `enabled: false` gets no traffic, and its share goes to the fallback.
- **IP rules** (`mode: "ip"`): `rules` is a list of `{cidr, url, enabled}` objects, IPv4 or IPv6, checked in order. The first enabled match wins. Visitors that match no rule go to `fallback` (or `url`), which is required. It also receives every visitor while the IP routing switch is off.

Set `enabled: false` to switch off a whole link. A disabled link of any kind returns 404. `enabled` on a variant or rule defaults to `true`.

The A/B test and IP routing switches on the Flagship page (`/shorten/flagship`) work differently. Switching one off sends every link of that type to its fallback, and single links are not affected. See [docs/flagship.md](docs/flagship.md).

Sign in and open `/shorten/links` to create, edit, enable, disable, or delete links without the API. Changes can take about a minute to reach every location.

## 🔑 Access Tokens

Shortening (`POST` to the home path: `POST /` by default, `POST /shorten` when `FRONTEND_HOME_PATH=/shorten`) and the Flagship settings API (`/settings/api/*`) require a personal access token issued by [`@dytsou/pattern`](https://www.npmjs.com/package/@dytsou/pattern). Send it as `Authorization: Bearer <token>`.

1. Set the Worker secret `PATTERN_SECRET` (at least 32 bytes, for example `openssl rand -base64 32`) and bind a KV namespace as `TOKENS`.
2. Create the first owner token once with the CLI, which calls `/admin/bootstrap` with the same secret. Put `PATTERN_SECRET` in `.prod.vars` first:
   `npx pattern-admin bootstrap https://<your-host> --env-file .prod.vars`
3. Sign in at `/admin/login` with the owner token, then issue member tokens on `/admin/manage/`. Members can create links and manage the shortening flag. Only owners can open `/admin/`.
4. Open the app. Without a session, the browser shows a token page at `/auth`. After the token is verified, the browser keeps it in an HttpOnly cookie and returns you to the app. API clients can send the same token as `Authorization: Bearer <token>`.

Grants for owner and member tokens are defined in `src/lib/auth.js`. Revoke a token on `/admin/manage/`; revocation reaches every location within about a minute.

## ⚙️ Configuration Options

### Frontend Configuration

`frontend.homePath` selects the product page route. It defaults to `/`. Set `FRONTEND_HOME_PATH` in `.env` (for example `/shorten`) to change it; local deploys send it to the Worker as a secret.

| Option                   | Description                                                | Default |
| ------------------------ | ---------------------------------------------------------- | ------- |
| `frontend.homePath`      | Worker path that serves the product UI                     | `/`     |
| `frontend.url`           | Optional origin for legacy hosted error/interstitial pages | `""`    |
| `frontend.pagesBase`     | Base URL for hosted error/interstitial pages               | `url`   |
| `frontend.workerOrigin`  | Public Worker origin for a separately hosted frontend      | `""`    |
| `frontend.displayDomain` | Domain shown in UI (null = auto-detect)                    | `null`  |
| `frontend.theme`         | UI theme selection                                         | `""`    |

### Worker Configuration

| Option                          | Description                                                     | Default    |
| ------------------------------- | --------------------------------------------------------------- | ---------- |
| `worker.no_ref`                 | Use the hosted no-referrer interstitial before redirecting      | `"off"`    |
| `worker.cors`                   | Add wildcard CORS headers for API responses                     | `"on"`     |
| `worker.unique_link`            | Reuse a key when the same URL has already been shortened        | `true`     |
| `worker.custom_link`            | Allow custom slugs                                              | `true`     |
| `SAFE_BROWSING_API_KEY`         | Optional Google Safe Browsing API key stored as a Worker secret | Unset      |
| `worker.min_random_key_length`  | Minimum length for generated keys                               | `6`        |
| `worker.random_chars`           | Characters used for generated keys                              | See config |
| `worker.max_custom_slug_length` | Maximum length for custom slugs                                 | `50`       |
| `worker.reserved_slugs`         | Slugs that cannot be used as custom links                       | See config |

### Security Configuration

| Option                              | Description                                                        | Default |
| ----------------------------------- | ------------------------------------------------------------------ | ------- |
| `security.rate_limit`               | Not implemented by the Worker                                      | Unused  |
| `security.validate_urls`            | URLs are always validated; this setting does not toggle validation | Unused  |
| `security.blocked_domains`          | Domain blocklists are not implemented by the Worker                | Unused  |
| `security.block_suspicious_domains` | Domain blocklists are not implemented by the Worker                | Unused  |

### Storage Configuration

| Option                 | Description                                                          | Default   |
| ---------------------- | -------------------------------------------------------------------- | --------- |
| `storage.binding_name` | Worker reads KV from `env.LINKS`; this config value is not consulted | `"LINKS"` |

## 🔧 Advanced Setup

### Custom Domain

1. Add a custom domain to the Cloudflare Worker.
2. If you use separately hosted error or interstitial pages, set `frontend.url` and `frontend.pagesBase` to their origin.

### Google Safe Browsing

1. Get an API key from [Google Cloud Console](https://developers.google.com/safe-browsing/v4/get-started)
2. Store it as a Worker secret:

```bash
pnpm exec cf workers secrets update SAFE_BROWSING_API_KEY
```

The Worker reads this secret at runtime. The key is not stored in `config/config.js`.

### Analytics Integration

Click analytics is not implemented, and the `analytics` object in `config/config.js` is not used by the Worker. Cloudflare Worker logs and traces are enabled in `cloudflare.config.ts`.

### Custom Error Pages

The Worker fetches optional error and interstitial pages from `frontend.pagesBase` (or `frontend.url` when `pagesBase` is not set). Add these files to your static host to customize them:

- **404 Page**: `404.html`
- **Error Page**: `error.html`
- **Security Warning**: `safe-browsing-warning.html`
- **No-Referrer Redirect**: `no-ref-page.html`

These files are not included in this repository. The Worker fetches their current contents from your static host when needed.

## 📖 API Documentation

The API reference is a static Swagger UI built from `docs/api/` and bundled into Worker assets. `/api` redirects to `/api/`, where the interactive reference is served.

### OpenAPI Specification

- **Format**: OpenAPI 3.1.0
- **Location**: [docs/api/openapi.yaml](docs/api/openapi.yaml)
- **Interactive UI**: [docs/api/index.html](docs/api/index.html), bundled into Worker assets and served at `/api/`
- **Offline Access**: [docs/api/index.html](docs/api/index.html) for local viewing

### Shorten URL

**POST** `/`

```json
{
  "url": "https://example.com/very-long-url",
  "custom_slug": "my-link"
}
```

The endpoint is the home path: `POST /` by default, and `POST /shorten` when the page is mounted at `/shorten` through `FRONTEND_HOME_PATH`. `custom_slug` is optional. The default Worker template requires a Bearer access token before creating a link.

**Response (201 Created):**

```json
{
  "short_url": "https://your-worker-domain.example/abc123"
}
```

**Error Response:**

```json
{
  "status": 400,
  "message": "Invalid URL format"
}
```

### Access Short URL

**GET** `/{key}`

Redirects to the stored destination with HTTP 302. Query parameters from the short URL are appended to the destination.

### Additional Endpoints

- **GET** `/` - Serves the public documentation landing page on production
- **GET** `/shorten` - Serves the Worker-hosted React interface on production
- **OPTIONS** - Returns a CORS preflight response

### Flagship Management API

The authenticated control plane manages the `shorten-routing` flag under `/settings/api`. Every request needs an `Authorization: Bearer <token>` header with a member or owner token. Writes send `application/json`.

| Method | Path                                         | Purpose                                                   |
| ------ | -------------------------------------------- | --------------------------------------------------------- |
| `GET`  | `/settings/api/flags`                        | Read the saved shortening flag                            |
| `POST` | `/settings/api/flag`                         | Create the `shorten-routing` flag                         |
| `PUT`  | `/settings/api/flag/shorten-routing`         | Save a draft with `expectedUpdatedAt` concurrency control |
| `POST` | `/settings/api/flag/shorten-routing/publish` | Publish the saved version                                 |

Targeting rules are evaluated by ascending priority. Conditions in a rule are combined with AND and can target country, region, continent, timezone, browser language, or UTM source, medium, and campaign. Supported operators are `equals`, `not_equals`, `contains`, `starts_with`, `ends_with`, `in`, and `not_in`. A rule can also set `rolloutPercentage` from 0 to 100; the Worker uses a stable visitor key for the canary assignment. See the OpenAPI schema for request and response shapes.

## 🛠️ Development

### Local Development

```bash
# Start local development server (`pnpm exec cf dev --port 8787` sets the port)
pnpm dev

# Replace TOKEN with a member token issued from /admin/manage/
curl -X POST http://localhost:8787/ \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"url": "https://example.com"}'
```

The Worker combines built-in defaults with non-secret bindings in `cloudflare.config.ts`; keep credentials in Worker secrets. Run `pnpm test` to execute the Worker tests.

### File Structure

```
shorten-url/
├── src/
│   ├── lib/                 # Validation, routes, KV, assets, and observability
│   ├── worker.js            # Production Worker entrypoint
│   └── worker.example.js    # Example Worker entrypoint
├── frontend/               # React product UI, about-page template, and build configuration
├── docs/
│   ├── index.html          # Documentation site homepage
│   ├── about.md            # Content rendered as the /about website page
│   └── api/
│       ├── index.html      # Swagger UI for API docs
│       └── openapi.yaml    # OpenAPI 3.1.0 specification
├── config/
│   ├── config.js            # Existing deployment template
│   └── config.example.js    # Configuration example
├── cloudflare.config.ts          # cf Worker config and bindings
├── .github/                # GitHub workflows and templates
├── .gitignore              # Ignores local-only files
└── README.md               # This file
```

## Security Considerations

- Keep API keys out of version control; store them as Worker secrets
- Issue member tokens with the narrowest grants you need, and revoke them on `/admin/manage/` when they are no longer used
- The Worker has no built-in per-IP rate limit or blocked-domain list
- Consider enabling Google Safe Browsing for redirect destinations
- Regularly monitor your KV storage usage

## Troubleshooting

### Common Issues

**"Failed to copy" error:**

- The app uses modern clipboard API with fallbacks
- Ensure you're using HTTPS (required for clipboard access)

**Worker deployment fails:**

- Confirm `src/worker.js`, `cloudflare.config.ts`, and `frontend/` are present
- Build the frontend so `frontend/dist/index.html` exists
- Ensure the `LINKS` KV namespace ID in `cloudflare.config.ts` is valid
- Ensure KV namespace ID is correct
- Verify you're logged into the correct Cloudflare account

**Custom slugs not working:**

- Check that `custom_link` is enabled in config
- Verify slug meets validation requirements (alphanumeric, hyphens, underscores only)
- Ensure slug is not in the reserved slugs list

**Frontend not loading:**

- Check that the Worker has an `ASSETS` binding and `frontend/dist/index.html` was built
- If shortening returns an invalid-path response, check that the frontend POST path is `/`
- Enable CORS if the frontend and Worker use different origins

**Rate limiting issues:**

- The Worker does not currently rate-limit requests. Add a rate limiter in front of shortening.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## Support

If you encounter any issues or have questions:

1. Check the [troubleshooting section](#-troubleshooting)
2. Search existing issues on GitHub
3. Create a new issue with detailed information

## Deployment Checklist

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
