import { LOGIN_PATH } from '../../../middleware/auth.ts'
import { escapeHtml } from '../../../shared/html.ts'
import { loginStyles } from './styles.ts'

export function loginPage({
  next,
  failed,
}: {
  next: string
  failed: boolean
}): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Enter access token</title>
    <style>${loginStyles}</style>
  </head>
  <body>
    <main>
      <h1>Enter your access token</h1>
      <p>This page needs a personal access token issued for Shorten URL.</p>
      ${failed ? '<p class="error" role="alert">That token cannot open this page.</p>' : ''}
      <form method="post" action="${LOGIN_PATH}">
        <label for="token">Access token</label>
        <input id="token" name="token" type="password" autocomplete="off" spellcheck="false" required />
        <input type="hidden" name="next" value="${escapeHtml(next)}" />
        <button type="submit">Continue</button>
      </form>
    </main>
  </body>
</html>
`
}
