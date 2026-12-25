<div align="center">
  <a href="https://github.com/dytsou/shorten-url" target="_blank" rel="noopener noreferrer">
    <img
      src="frontend/static/social-preview.svg"
    />
  </a>
</div>

A URL shortener built with Cloudflare Workers, Cloudflare KV, and a responsive React interface. On the production branch, the Worker serves the product UI at `/shorten`, keeps shortening APIs at the root, and serves its bundled documentation at `/` and `/about`. The API reference is bundled into Worker assets and served at `/api/`.

[![Built with Cloudflare](https://workers.cloudflare.com/built-with-cloudflare.svg)](https://cloudflare.com)
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/dytsou/shorten-url)

## Features

- **URL Shortening**: Create short links stored in Cloudflare KV and redirect with HTTP 302
- **Custom Slugs**: Optionally choose a slug using letters, numbers, hyphens, or underscores
- **Advanced Routing**: Build A/B splits and IP rules, each with a fallback, from the Shorten URL page
- **Access Tokens**: Shortening and the settings API require a personal access token from `@dytsou/pattern`
- **Responsive Design**: Worker-hosted React interface supports desktop and mobile screens
- **Links Management**: Search, page through, enable, disable, and delete links at `/shorten/links`
- **Routing Switches**: Turn the A/B and IP routing switches on or off at `/shorten/flagship`, backed by Flagship
- **Unique Links**: Optionally reuse the same short key when the destination URL already exists
- **URL Safety**: Validate submitted URLs and optionally check redirect destinations with Google Safe Browsing
- **Copy Support**: Copy shortened URLs with a manual-selection fallback
- **Hosted Error Pages**: Configure external 404, error, Safe Browsing warning, and no-referrer pages
- **API Documentation**: API reference in [docs/api.md](docs/api.md), with a Swagger UI served at `/api/`
- **Worker Observability**: Structured logs and traces are supported

The Worker does not implement click analytics, per-IP rate limiting, or blocked-domain lists. The similarly named settings in `config/config.ts` are not used by the current Worker.

## Quick Start

For a local setup, install the declared packages and use the root commands:

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm dev
```

On production, the Worker serves the UI at `GET /shorten`, the bundled documentation landing page at `GET /`, the usage guide at `GET /about`, and the API reference at `GET /api/`.

To deploy, follow [docs/deployment.md](docs/deployment.md). Every configuration option is listed in [docs/configuration.md](docs/configuration.md).

## Short link routing

`POST /` can create three kinds of short links:

- **Single** (`mode: "single"`, the default): `url` is the destination. It has no fallback.
- **A/B split** (`mode: "ab"`): `variants` is a list of `{url, weight, enabled}` objects. Weights are whole numbers from 1 to 100, and the enabled variants must add up to 100 or less. A visitor keeps the same destination through a `shorten_url_visitor` cookie. The `fallback` URL is required. It takes the weight the enabled variants leave unused, and every visitor while the A/B test switch is off. A variant with `enabled: false` gets no traffic, and its share goes to the fallback.
- **IP rules** (`mode: "ip"`): `rules` is a list of `{cidr, url, enabled}` objects, IPv4 or IPv6, checked in order. The first enabled match wins. Visitors that match no rule go to `fallback` (or `url`), which is required. It also receives every visitor while the IP routing switch is off.

Set `enabled: false` to switch off a whole link. A disabled link of any kind returns 404. `enabled` on a variant or rule defaults to `true`.

The A/B test and IP routing switches on the Flagship page (`/shorten/flagship`) work differently. Switching one off sends every link of that type to its fallback, and single links are not affected. See [docs/flagship.md](docs/flagship.md).

Sign in and open `/shorten/links` to view, enable, disable, or delete links. Create links on the Shorten URL page. Changes can take about a minute to reach every location.

## Access tokens

Shortening and the Flagship settings API require a personal access token issued by [`@dytsou/pattern`](https://www.npmjs.com/package/@dytsou/pattern). Send it as `Authorization: Bearer <token>`. Setting up the first owner token, issuing member tokens, and revoking them are covered in [docs/access-tokens.md](docs/access-tokens.md).

## API Documentation

The HTTP API is documented in [docs/api.md](docs/api.md). It covers the shortening endpoint with its single, A/B split, and IP rule request shapes, the redirect, the admin page endpoints, and the Flagship management API.

The interactive reference is served by the Worker at `/api/`. The OpenAPI 3.1.0 source is [docs/api/openapi.yaml](docs/api/openapi.yaml), and [docs/api/index.html](docs/api/index.html) can be opened locally.

## Documentation

- [Deployment](docs/deployment.md): Cloudflare deployment, manual deployment, custom domains, Google Safe Browsing, security considerations, and the deployment checklist
- [Configuration](docs/configuration.md): frontend, Worker, security, and storage options, and custom error pages
- [Access tokens](docs/access-tokens.md): setting up the first owner token and issuing member tokens
- [Routing switches](docs/flagship.md): the Flagship switches for A/B and IP routing
- [API reference](docs/api.md): endpoints, request shapes, and the Flagship management API
- [Development](docs/development.md): local development, tests, and file structure
- [Troubleshooting](docs/troubleshooting.md): common problems and fixes

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to fork the repository, run the checks, and open a pull request.

## Support

If you encounter any issues or have questions:

1. Check the [troubleshooting guide](docs/troubleshooting.md)
2. Search existing issues on GitHub
3. Create a new issue with detailed information
