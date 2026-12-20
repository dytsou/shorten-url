# Configuration

Deployment settings come from `config/config.ts`, `cloudflare.config.ts`, `.env` for values that are sent to the Worker as secrets, and Worker secrets. Keep credentials in Worker secrets, never in tracked configuration.

## Frontend configuration

`frontend.homePath` selects the product page route. It defaults to `/`. Set `FRONTEND_HOME_PATH` in `.env` (for example `/shorten`) to change it; local deploys send it to the Worker as a secret.

| Option                   | Description                                                | Default |
| ------------------------ | ---------------------------------------------------------- | ------- |
| `frontend.homePath`      | Worker path that serves the product UI                     | `/`     |
| `frontend.url`           | Optional origin for legacy hosted error/interstitial pages | `""`    |
| `frontend.pagesBase`     | Base URL for hosted error/interstitial pages               | `url`   |
| `frontend.workerOrigin`  | Public Worker origin for a separately hosted frontend      | `""`    |
| `frontend.displayDomain` | Domain shown in UI (null = auto-detect)                    | `null`  |
| `frontend.theme`         | UI theme selection                                         | `""`    |

## Worker configuration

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

## Security configuration

| Option                              | Description                                                        | Default |
| ----------------------------------- | ------------------------------------------------------------------ | ------- |
| `security.rate_limit`               | Not implemented by the Worker                                      | Unused  |
| `security.validate_urls`            | URLs are always validated; this setting does not toggle validation | Unused  |
| `security.blocked_domains`          | Domain blocklists are not implemented by the Worker                | Unused  |
| `security.block_suspicious_domains` | Domain blocklists are not implemented by the Worker                | Unused  |

## Storage configuration

| Option                 | Description                                                          | Default   |
| ---------------------- | -------------------------------------------------------------------- | --------- |
| `storage.binding_name` | Worker reads KV from `env.LINKS`; this config value is not consulted | `"LINKS"` |

## Analytics integration

Click analytics is not implemented, and the `analytics` object in `config/config.ts` is not used by the Worker. Cloudflare Worker logs and traces are enabled in `cloudflare.config.ts`.

## Custom error pages

For custom error and interstitial pages, set `frontend.pagesBase` to the directory containing those files.

The Worker fetches optional error and interstitial pages from `frontend.pagesBase` (or `frontend.url` when `pagesBase` is not set). Add these files to your static host to customize them:

- **404 Page**: `404.html`
- **Error Page**: `error.html`
- **Security Warning**: `safe-browsing-warning.html`
- **No-Referrer Redirect**: `no-ref-page.html`

These files are not included in this repository. The Worker fetches their current contents from your static host when needed.
