# API reference

The Worker serves a static Swagger UI built from `docs/api/` and bundled into its assets. `/api` redirects to `/api/`, where the interactive reference is served. The full request and response schemas live in [docs/api/openapi.yaml](api/openapi.yaml), which is OpenAPI 3.1.0. The offline copy of the UI is [docs/api/index.html](api/index.html).

## Shorten URL

**POST** `/` (or `POST /shorten` when the product page is mounted at `/shorten` through `FRONTEND_HOME_PATH`)

The endpoint is `SHORTEN_API_PATH` when that is set. Otherwise it is the home path. The default Worker template requires a Bearer access token before it creates a link. `custom_slug` is optional. `mode` selects the kind of link and defaults to `single`.

### Single link

```json
{
  "url": "https://example.com/very-long-url",
  "custom_slug": "my-link"
}
```

### A/B split

```json
{
  "mode": "ab",
  "custom_slug": "campaign",
  "variants": [
    { "url": "https://a.example/", "weight": 50 },
    { "url": "https://b.example/", "weight": 50 }
  ],
  "fallback": "https://fallback.example/"
}
```

### IP rules

```json
{
  "mode": "ip",
  "custom_slug": "vip",
  "rules": [{ "cidr": "203.0.113.0/24", "url": "https://vip.example/" }],
  "fallback": "https://fallback.example/"
}
```

Set `enabled: false` on the request to switch off a whole link, or on a variant or rule to take only that row out of rotation. See the README section on short link routing for how weights and fallbacks combine.

### Responses

**201 Created**

```json
{
  "short_url": "https://your-worker-domain.example/abc123"
}
```

**Error** (for JSON requests)

```json
{
  "status": 400,
  "message": "Invalid URL format"
}
```

## Access short URL

**GET** `/{key}`

Redirects to the stored destination with HTTP 302. Query parameters from the short URL are appended to the destination. A disabled link returns 404.

## Other endpoints

- **GET** `/` serves the public documentation landing page on production.
- **GET** `/shorten` serves the Worker-hosted React interface on production.
- **GET** `/auth` serves the token sign-in page. Posting a valid token sets the session cookie.
- **OPTIONS** returns a CORS preflight response.

## Admin page endpoints

The links and routing switch pages send their data through JSON endpoints under the page path. These calls use the session cookie set at `/auth`, not a Bearer header.

| Method | Path                       | Purpose                                           |
| ------ | -------------------------- | ------------------------------------------------- |
| `GET`  | `/shorten/links/api`       | List links, with `cursor`, `back`, and `q` query  |
| `POST` | `/shorten/links/toggle`    | Enable or disable one link                        |
| `POST` | `/shorten/links/delete`    | Delete one link                                   |
| `GET`  | `/shorten/flagship/api`    | Read the state of the A/B and IP routing switches |
| `POST` | `/shorten/flagship/switch` | Turn one routing switch on or off                 |

The paths above assume the default home path. Replace `/shorten` with your `FRONTEND_HOME_PATH`.

## Flagship management API

The authenticated control plane manages the `shorten-routing` flag under `/settings/api`. Every request needs an `Authorization: Bearer <token>` header with a member or owner token. Writes send `application/json`.

| Method | Path                                         | Purpose                                                   |
| ------ | -------------------------------------------- | --------------------------------------------------------- |
| `GET`  | `/settings/api/flags`                        | Read the saved shortening flag                            |
| `POST` | `/settings/api/flag`                         | Create the `shorten-routing` flag                         |
| `PUT`  | `/settings/api/flag/shorten-routing`         | Save a draft with `expectedUpdatedAt` concurrency control |
| `POST` | `/settings/api/flag/shorten-routing/publish` | Publish the saved version                                 |

Targeting rules are evaluated by ascending priority. Conditions in a rule are combined with AND and can target country, region, continent, timezone, browser language, or UTM source, medium, and campaign. Supported operators are `equals`, `not_equals`, `contains`, `starts_with`, `ends_with`, `in`, and `not_in`. A rule can also set `rolloutPercentage` from 0 to 100; the Worker uses a stable visitor key for the canary assignment. See the OpenAPI schema for request and response shapes.
