# Flagship routing switches

The Worker uses the first-party Cloudflare Flagship binding when it is
provisioned as `env.FLAGS`. The Flagship code sits behind typed adapters in
`src/lib/features/flagship/service/` and `src/lib/features/routing-switches/service/switches.ts`. If the binding is
missing, evaluation fails, or it takes longer than 200 ms, routing stays as
configured.

## Routing switches

`/shorten/flagship` (the app path plus `/flagship`) is a server-rendered
switch page. It has no JSON editor. It shows two master switches:

- **A/B test links** (flag `shorten-ab-fallback`)
- **IP routing links** (flag `shorten-ip-fallback`)

Switching one off sends every link of that type to its fallback. A link that
you disable on the Short links page still returns 404, and single links are not
affected by either switch.

The page creates each switch flag the first time you toggle it. A switch flag
is a JSON flag with two variations, `normal` and `fallback`, and it serves
`normal` by default. Turning a switch off enables the flag, and one rule with no
conditions then serves `fallback`. Turning it back on disables the flag, which
serves `normal` again.

If the flag does not exist yet, or evaluation fails, the switch counts as on.
That keeps links working when Flagship is unavailable. Flagship changes can take
up to 30 seconds to reach every location.

The rule has no conditions, and the Flagship documentation does not say whether
an empty condition list matches every request. Check the first switch-off in
production: its links should redirect to their fallbacks within about 30
seconds. If they do not, the rule needs a condition, and this switch model
needs changing.

## Provisioning

1. Run `pnpm flagship:create`. It reuses the `shorten-url` Flagship app if one
   exists, or creates it with `cf flagship apps create`, then writes
   `FLAGSHIP_APP_ID` to `.env`. When that variable is set, `cloudflare.config.ts`
   binds the `FLAGS` binding (see `cloudflare.config.ts`).
2. Configure the protected settings API secrets and variables:
   `CLOUDFLARE_ACCOUNT_ID`, `FLAGSHIP_APP_ID`, `FLAGSHIP_API_TOKEN`, and
   `PATTERN_SECRET`, and bind the `TOKENS` KV namespace. See Access Tokens in
   the README for issuing owner and member tokens.
3. Deploy the Worker. Sign in with a member or owner token, open
   `/shorten/flagship`, and switch the routing types as needed.

The homepage `shorten-routing` flag is no longer edited on the switch page. It
is still served by the settings API and can be managed in the Flagship
dashboard.

## Management API

Writes to the switch page require a member or owner token, sent as a session
cookie from the token page. A cross-origin write is refused. Flagship API
tokens stay server-side and are never sent to the browser.

When the built `frontend/` app is deployed to GitHub Pages or another static
host, set its `shorten-url-worker-origin` meta tag to the public Worker origin.
The frontend tabs and settings API requests use that origin. Leave the tag
empty when the Worker serves the page so the current origin remains the
fallback. The origin is public and must also match `frontend.workerOrigin` in
the local config example; do not put any Flagship API token or PATTERN_SECRET in
the HTML or frontend config.
