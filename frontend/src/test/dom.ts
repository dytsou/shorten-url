import type { ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

// hono/css writes its rules into <style id="hono-css">; jsdom needs the element
// attached before it will hand out a sheet, so provide it up front.
if (!document.getElementById('hono-css')) {
  const style = document.createElement('style')
  style.id = 'hono-css'
  document.head.appendChild(style)
}

// Mounts an element into a detached container, inside act so effects run.
export function renderElement(element: ReactElement): {
  container: HTMLDivElement
  unmount: () => void
} {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)
  act(() => {
    root.render(element)
  })
  return {
    container,
    unmount: () => {
      act(() => root.unmount())
      container.remove()
    },
  }
}

// Lets pending promises and effects settle.
export async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

// Types into a controlled input the way a user would.
export function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

export function buttonWith(
  container: HTMLElement,
  label: string,
): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === label,
  )
  if (!found) throw new Error(`No button "${label}"`)
  return found
}

export function rowFor(
  container: HTMLElement,
  key: string,
): HTMLTableRowElement {
  const found = [...container.querySelectorAll('tbody tr')].find(
    (row) => row.querySelector('a')?.textContent === `/${key}`,
  )
  if (!found) throw new Error(`No row for /${key}`)
  return found as HTMLTableRowElement
}

// A click inside act, so the state it causes is flushed before the next check.
export function press(button: HTMLButtonElement): void {
  act(() => {
    button.click()
  })
}
