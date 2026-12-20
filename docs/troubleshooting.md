# Troubleshooting

## Common issues

**"Failed to copy" error:**

- The app uses modern clipboard API with fallbacks
- Ensure you're using HTTPS (required for clipboard access)

**Worker deployment fails:**

- Confirm `src/worker.ts`, `cloudflare.config.ts`, and `frontend/` are present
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
