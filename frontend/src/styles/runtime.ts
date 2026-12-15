import { globalStyles } from './global.ts'

const STYLE_ID = 'hono-css'

export function mountStyles(): void {
  if (!document.querySelector(`style#${STYLE_ID}`)) {
    const style = document.createElement('style')
    style.id = STYLE_ID
    document.head.append(style)
  }
  String(globalStyles)
}
