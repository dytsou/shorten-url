export const loginStyles: string = `
  :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f6f4; color: #1c1c1a; }
  main { width: min(420px, calc(100vw - 32px)); }
  h1 { font-size: 1.5rem; margin: 0 0 0.5rem; }
  p { margin: 0 0 1rem; line-height: 1.5; }
  label { display: block; font-weight: 600; margin-bottom: 0.4rem; }
  input { box-sizing: border-box; width: 100%; padding: 0.6rem 0.7rem; font: inherit; border: 1px solid #8a8a84; border-radius: 6px; }
  button { margin-top: 0.8rem; padding: 0.6rem 1rem; font: inherit; font-weight: 600; border: 0; border-radius: 6px; background: #1c1c1a; color: #f6f6f4; cursor: pointer; }
  .error { color: #a4161a; }
  @media (prefers-color-scheme: dark) {
    body { background: #161614; color: #ecece8; }
    input { background: #1f1f1c; color: #ecece8; border-color: #6b6b65; }
    button { background: #ecece8; color: #161614; }
    .error { color: #ff8a8a; }
  }
`
