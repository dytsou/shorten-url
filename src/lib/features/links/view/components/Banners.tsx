import { cx } from 'hono/css'
import type { JSX } from 'hono/jsx/jsx-runtime'
import { errorBox, noticeBox, toast } from '../styles/status.ts'

// Messages from a plain form post, shown in place.
export function FlashBanners({
  notice,
  error,
}: {
  notice: string
  error: string
}): JSX.Element {
  return (
    <>
      {notice ? (
        <p class={noticeBox} role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p class={errorBox} role="alert">
          {error}
        </p>
      ) : null}
    </>
  )
}

// Popouts for background actions. They float at the top of the window and
// stay hidden until a script fills them in.
export function ToastRegions(): JSX.Element {
  return (
    <>
      <p id="toggle-notice" role="status" class={cx(noticeBox, toast)} hidden />
      <p id="toggle-error" role="alert" class={cx(errorBox, toast)} hidden />
    </>
  )
}
