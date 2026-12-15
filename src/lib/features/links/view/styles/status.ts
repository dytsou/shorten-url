import { css } from 'hono/css'
import type { Css } from './types.ts'

export const muted: Css = css`
  color: #6b6b65;
  @media (prefers-color-scheme: dark) {
    color: #a4a49c;
  }
`

export const enabledText: Css = css`
  color: #1d6b32;
  @media (prefers-color-scheme: dark) {
    color: #7bd38f;
  }
`

export const disabledText: Css = css`
  color: #8a1c1c;
  @media (prefers-color-scheme: dark) {
    color: #ff9a9a;
  }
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
  background: #e4e4de;
  color: #1c1c1a;
  @media (prefers-color-scheme: dark) {
    background: #33332f;
    color: #ecece8;
  }
`

export const danger: Css = css`
  background: #8a1c1c;
  color: #fff;
  @media (prefers-color-scheme: dark) {
    background: #b03a3a;
  }
`

export const noticeBox: Css = css`
  padding: 10px 12px;
  border-radius: 6px;
  background: #e4f1e6;
  @media (prefers-color-scheme: dark) {
    background: #1f3a25;
  }
`

export const errorBox: Css = css`
  padding: 10px 12px;
  border-radius: 6px;
  background: #f7dada;
  color: #7a1313;
  @media (prefers-color-scheme: dark) {
    background: #4a1d1d;
    color: #ffd6d6;
  }
`
