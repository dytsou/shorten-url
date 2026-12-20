import { css } from 'hono/css'
import type { Css } from './types.ts'

export const muted: Css = css`
  color: #6b6b65;
`

export const actions: Css = css`
  white-space: nowrap;
  & form {
    display: inline;
    margin-left: 8px;
  }
`

export const buttons: Css = css`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
`

export const secondary: Css = css`
  background: #fff;
  color: #1c1c1a;
  border: 1px solid #8a8a84;
`

export const danger: Css = css`
  background: #8a1c1c;
  color: #fff;
`

export const noticeBox: Css = css`
  padding: 10px 12px;
  border-radius: 6px;
  background: #e4f1e6;
`

export const errorBox: Css = css`
  padding: 10px 12px;
  border-radius: 6px;
  background: #f7dada;
  color: #7a1313;
`

export const typeTag: Css = css`
  display: inline-block;
  margin-bottom: 4px;
  padding: 0 6px;
  border: 1px solid #8a8a84;
  border-radius: 4px;
  color: #3a3a36;
  font-size: 12px;
  font-weight: 600;
`

export const toast: Css = css`
  position: fixed;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  width: min(560px, calc(100% - 32px));
  margin: 0;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
`
