# Development

## Local development

```bash
# Start local development server (`pnpm exec cf dev --port 8787` sets the port)
pnpm dev

# Replace TOKEN with a member token issued from /admin/manage/
curl -X POST http://localhost:8787/ \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"url": "https://example.com"}'
```

The Worker combines built-in defaults with non-secret bindings in `cloudflare.config.ts`; keep credentials in Worker secrets. Run `pnpm test` for the Worker and frontend tests, `pnpm typecheck` for type checks, and `pnpm check:ci` for Biome.

## File structure

```
shorten-url/
├── src/
│   ├── app/                 # Hono routes, service container, and fallback page flow
│   ├── middleware/          # Cross-cutting authentication and fetch observability
│   ├── features/            # One folder per feature: handler, service, domain
│   ├── shared/              # Constants, crypto, responses, validation, link model, API contract, logging
│   └── worker.ts            # Worker entrypoint
├── frontend/                # React product UI (src/), about-page template, and build configuration
├── scripts/                 # Deploy and Flagship setup scripts
├── tests/                   # Vitest suites for the Worker and frontend helpers
├── docs/
│   ├── index.html           # Documentation site homepage
│   ├── about.md             # Content rendered as the /about website page
│   ├── access-tokens.md     # Access token setup
│   ├── api.md               # API reference
│   ├── configuration.md     # Configuration options
│   ├── deployment.md        # Deployment, custom domains, and security
│   ├── development.md       # This file
│   ├── flagship.md          # Routing switches and Flagship setup
│   ├── troubleshooting.md   # Common problems and fixes
│   └── api/
│       ├── index.html       # Swagger UI for API docs
│       └── openapi.yaml     # OpenAPI 3.1.0 specification
├── config/
│   └── config.ts            # Deployment configuration
├── cloudflare.config.ts     # cf Worker config and bindings
├── .github/                 # GitHub workflows and templates
├── .gitignore               # Ignores local-only files
└── README.md                # Overview and links to the docs
```
