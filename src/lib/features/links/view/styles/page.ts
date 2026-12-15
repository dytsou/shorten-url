import { css } from 'hono/css'
import type { Css } from './types.ts'

export const pageStyles: Css = css`
  :-hono-global {
    :root {
      color-scheme: light dark;
      font-family: system-ui, sans-serif;
    }
    body {
      margin: 0;
      background: #f6f6f4;
      color: #1c1c1a;
    }
    main {
      max-width: 1000px;
      margin: 0 auto;
      padding: 24px 16px 48px;
    }
    a {
      color: inherit;
    }
    h1 {
      font-size: 1.5rem;
      margin: 0.5rem 0;
    }
    h2 {
      font-size: 1.1rem;
      margin: 1.5rem 0 0.5rem;
    }
    input,
    select {
      box-sizing: border-box;
      padding: 8px;
      font: inherit;
      border: 1px solid #8a8a84;
      border-radius: 6px;
      background: #fff;
      color: inherit;
    }
    label {
      display: block;
      font-weight: 600;
      margin: 10px 0 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: #fff;
      border-radius: 8px;
    }
    th,
    td {
      text-align: left;
      vertical-align: top;
      padding: 8px;
      border-bottom: 1px solid #e4e4de;
      font-size: 14px;
    }
    button {
      padding: 8px 14px;
      font: inherit;
      font-weight: 600;
      border: 0;
      border-radius: 6px;
      background: #1c1c1a;
      color: #f6f6f4;
      cursor: pointer;
    }
    @media (prefers-color-scheme: dark) {
      body {
        background: #161614;
        color: #ecece8;
      }
      table,
      input,
      select {
        background: #1f1f1c;
        border-color: #6b6b65;
      }
      th,
      td {
        border-color: #33332f;
      }
      button {
        background: #ecece8;
        color: #161614;
      }
    }
  }
`
