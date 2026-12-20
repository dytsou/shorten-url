import { adminButton, adminPage, muted, problemNotice } from "../styles/admin.ts";
import { joinClasses } from "../styles/classes.ts";

// The token form. It posts to /auth, which checks the token and sets the
// session cookie, then sends the visitor to `next`.
export function LoginPage() {
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next") ?? "/";
  const failed = params.get("error") === "1";
  return (
    <section className={String(adminPage)} aria-labelledby="login-title">
      <h1 id="login-title">Enter your access token</h1>
      <p className={String(muted)}>
        This page needs a personal access token issued for Shorten URL.
      </p>
      {failed ? (
        <p role="alert" className={String(problemNotice)}>
          That token cannot open this page.
        </p>
      ) : null}
      <form method="post" action="/auth">
        <label htmlFor="token">Access token</label>
        <input
          id="token"
          name="token"
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <input type="hidden" name="next" value={next} />
        <p>
          <button type="submit" className={joinClasses(adminButton)}>
            Continue
          </button>
        </p>
      </form>
    </section>
  );
}
