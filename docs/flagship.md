# Flagship shortening controls

The two maintained Worker entrypoints use the first-party Cloudflare Flagship
binding when it is provisioned as `env.FLAGS`. The binding is intentionally
behind a typed adapter in `src/lib/flagship.js`: if the binding is absent, its
response is malformed, or evaluation reports an error, requests use the
existing shortening page and redirect behavior.

## Provisioning

1. Run `pnpm flagship:create`. It reuses the `shorten-url` Flagship app if one
   exists, or creates it with `cf flagship apps create`, then writes
   `FLAGSHIP_APP_ID` to `.env`. When that variable is set, `cloudflare.config.ts`
   binds the `FLAGS` binding (see `cloudflare.config.ts`).
2. Create the JSON flag `shorten-routing`. Variations must be objects with a
   single `url` field. Rules can target the `country` attribute with `in` and
   two-letter country codes, apply a percentage rollout, or combine both.
   Percentage rules use Flagship's `targetingKey` bucketing attribute. The
   Worker assigns an opaque first-party cookie so a browser keeps its canary
   assignment between visits. Set the control variation as the default; users
   outside a rollout receive its destination.
   A single 5% rule gives a 5% canary and sends the rest to the default. When
   splitting one audience across multiple variants, use cumulative thresholds:
   30%, 70%, and 100% produce a 30/40/30 split. Repeat the same audience
   conditions and bucketing attribute on those rules.
3. Configure the protected settings API secrets/variables:
   `CLOUDFLARE_ACCOUNT_ID`, `FLAGSHIP_APP_ID`, `FLAGSHIP_API_TOKEN`, and
   `PATTERN_SECRET`, and bind the `TOKENS` KV namespace. See Access Tokens in
   the README for issuing owner and member tokens.
4. Deploy the Worker. Operators sign in with a member or owner token and open
   `/shorten/flagship` (the app path plus `/flagship`), the server-rendered management
   page. It has no client-side routing.

When the built `frontend/` app is deployed to GitHub Pages or another static
host, set its `shorten-url-worker-origin` meta tag to the public Worker origin.
The frontend tabs and settings API requests use that origin. Leave the tag
empty when the Worker serves the page so the current origin remains the
fallback. The origin is public and must also match `frontend.workerOrigin` in
the local config example; do not put any Flagship API token or PATTERN_SECRET in
the HTML or frontend config.

The settings API uses the documented Cloudflare Flagship management API for
country targeting, percentage rollouts, listing, creating, updating, and
enabling the published flag. The API's full-replacement update is the atomic
publication boundary; there is no second Worker-owned draft store. API tokens
stay server-side. Writes require
a member or owner token in the `Authorization: Bearer` header and JSON
requests. A stale
`updated_at` value is rejected with
`409` instead of overwriting another operator's edit.

The installed repository tooling does not provide a `Flagship` TypeScript
declaration or management client package, so the adapter uses the documented
binding method (`getObjectDetails`) and an explicit JSDoc interface. This
keeps local Vitest runs runnable without inventing a second KV-backed flag
authority. Until the official binding is configured, settings management
returns a non-sensitive `503` and visitor traffic falls back safely. Mutations
accept the Worker origin or the configured origin that hosts `frontend/`, and
the Worker returns credential-compatible CORS headers for that frontend.
