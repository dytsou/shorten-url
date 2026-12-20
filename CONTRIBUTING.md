# Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## Before you open a pull request

Run the same checks CI runs:

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm run check:ci
pnpm run typecheck
pnpm test
```

CI runs these in the same order. `pnpm build` compiles the React frontend into `frontend/dist`, and `pnpm run check:ci` runs Biome in CI mode.

## Commit messages

Start each commit subject with a type, such as `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `style:`, or `chore:`, followed by a short imperative summary.

## Pull requests

The pull request template in `.github/pull_request_template.md` has three sections:

- **Type of changes**: one of Feature, Fix, Docs, Refactor, CI, Test, or Chore
- **Purpose**: why the change is needed and what it resolves, with issue numbers when there are any
- **Additional Information**: details a reviewer needs, such as decisions, trade-offs, and links
