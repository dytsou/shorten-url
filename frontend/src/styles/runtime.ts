import { Style } from 'hono/css'
import { html } from 'hono/html'
import { HtmlEscapedCallbackPhase, resolveCallback } from 'hono/utils/html'
import * as styleModules from './index.ts'

const STYLE_ID = 'hono-css'

// hono/css only writes rules when its own renderer emits them, so render every
// style module once through the same <Style /> path the server-side pages use.
export async function mountStyles(): Promise<void> {
  const cssObjects = Object.values(styleModules).filter(
    (value) => value instanceof Promise,
  )
  const markup = await resolveCallback(
    await html`${Style()}${cssObjects}`,
    HtmlEscapedCallbackPhase.Stringify,
    false,
    {},
  )
  document.head.querySelector(`style#${STYLE_ID}`)?.remove()
  document.head.insertAdjacentHTML('beforeend', markup)
}
