import { css } from 'hono/css'

export const globalStyles: ReturnType<typeof css> = css`
  :-hono-global {
    :root {
      color: #202a25;
      background: #f3f5f4;
      color-scheme: light;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-synthesis: none;
      text-rendering: optimizeLegibility;
      --ink: #202a25;
      --ink-soft: #3d4b43;
      --surface: #fff;
      --paper: #f3f5f4;
      --atlas-red: #13845f;
      --atlas-red-dark: #116b4d;
      --atlas-blue-deep: #116b4d;
      --muted: #68756e;
      --muted-light: #859189;
      --line: #d5ddd8;
    }
    * {
      box-sizing: border-box;
    }
    html {
      min-width: 320px;
      background: var(--paper);
    }
    body {
      min-width: 320px;
      min-height: 100vh;
      margin: 0;
      overflow-x: hidden;
      background: var(--paper);
    }
    button,
    input,
    select {
      font: inherit;
    }
    button,
    a {
      -webkit-tap-highlight-color: transparent;
    }
    a {
      color: inherit;
    }
    button {
      cursor: pointer;
    }
    button:disabled {
      cursor: not-allowed;
      opacity: 0.55;
    }
    button:focus-visible,
    a:focus-visible,
    input:focus-visible,
    select:focus-visible {
      outline: 2px solid rgba(19, 132, 95, 0.55);
      outline-offset: 2px;
    }
    input {
      width: 100%;
      min-height: 42px;
      padding: 0 0.9rem;
      border: 1px solid var(--line);
      border-radius: 4px;
      color: var(--ink);
      background: #fff;
      outline: none;
      transition:
        border-color 180ms ease,
        background 180ms ease,
        box-shadow 180ms ease;
    }
    input::placeholder {
      color: var(--muted-light);
    }
    input:hover,
    input:focus {
      border-color: var(--atlas-red);
      background: #fff;
      box-shadow: none;
    }
  }
`
