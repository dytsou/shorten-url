import { css } from 'hono/css'
import type { Css } from './types.ts'

export const card: Css = css`
  background: #fff;
  border: 1px solid #d4d4ce;
  border-radius: 8px;
  padding: 16px;
  margin-top: 12px;
  @media (prefers-color-scheme: dark) {
    background: #1f1f1c;
    border-color: #6b6b65;
  }
`

export const columns: Css = css`
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
`

export const columnHead: Css = css`
  display: flex;
  gap: 8px;
  font-size: 0.85rem;
  color: #6b6b65;
  margin-bottom: 4px;
  @media (prefers-color-scheme: dark) {
    color: #a4a49c;
  }
`

export const grow: Css = css`
  flex: 1;
  min-width: 0;
`

export const switchHead: Css = css`
  flex: 0 0 72px;
  width: 72px;
`

export const linkForm: Css = css`
  &:has(#mode option[value="single"]:checked) [data-modes]:not([data-modes~="single"]),
  &:has(#mode option[value="rules"]:checked) [data-modes]:not([data-modes~="rules"]) {
    display: none;
  }
  &:has(#mode option[value="rules"]:checked)
    [data-rule]:has(input[type="checkbox"]:not(:checked))
    input:not([type="checkbox"]) {
    opacity: 0.5;
  }
`
