# Access tokens

Shortening (`POST` to the home path: `POST /` by default, `POST /shorten` when `FRONTEND_HOME_PATH=/shorten`) and the Flagship settings API (`/settings/api/*`) require a personal access token issued by [`@dytsou/pattern`](https://www.npmjs.com/package/@dytsou/pattern). Send it as `Authorization: Bearer <token>`.

## Setting up the first owner token

1. Set the Worker secret `PATTERN_SECRET` (at least 32 bytes, for example `openssl rand -base64 32`) and bind a KV namespace as `TOKENS`.
2. Create the first owner token once with the CLI, which calls `/admin/bootstrap` with the same secret. Put `PATTERN_SECRET` in `.prod.vars` first:
   `npx pattern-admin bootstrap https://<your-host> --env-file .prod.vars`
3. Sign in at `/admin/login` with the owner token, then issue member tokens on `/admin/manage/`. Members can create links and manage the shortening flag. Only owners can open `/admin/`.
4. Open the app. Without a session, the browser shows a token page at `/auth`. After the token is verified, the browser keeps it in an HttpOnly cookie and returns you to the app. API clients can send the same token as `Authorization: Bearer <token>`.

## Grants and revocation

Grants for owner and member tokens are defined in `src/middleware/auth.ts`. Revoke a token on `/admin/manage/`; revocation reaches every location within about a minute.
