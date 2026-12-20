import type { JSX } from 'hono/jsx/jsx-runtime'
import { LOGIN_PATH } from '../../../../middleware/auth.ts'

export function LoginForm({
  next,
  failed,
}: {
  next: string
  failed: boolean
}): JSX.Element {
  return (
    <main>
      <h1>Enter your access token</h1>
      <p>This page needs a personal access token issued for Shorten URL.</p>
      {failed ? (
        <p class="error" role="alert">
          That token cannot open this page.
        </p>
      ) : null}
      <form method="post" action={LOGIN_PATH}>
        <label for="token">Access token</label>
        <input
          id="token"
          name="token"
          type="password"
          autocomplete="off"
          spellcheck={false}
          required
        />
        <input type="hidden" name="next" value={next} />
        <button type="submit">Continue</button>
      </form>
    </main>
  )
}
