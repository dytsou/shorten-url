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

export const weightCol: Css = css`
  flex: 0 0 7rem;
  width: 7rem;
`

export const readonlyWeight: Css = css`
  box-sizing: border-box;
  flex: 0 0 7rem;
  width: 7rem;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding: 8px;
  border: 1px solid #8a8a84;
  border-radius: 6px;
  background: #ecece8;
  color: #6b6b65;
  user-select: none;
  @media (prefers-color-scheme: dark) {
    background: #2a2a27;
    border-color: #6b6b65;
    color: #a4a49c;
  }
`

export const switchHead: Css = css`
  flex: 0 0 72px;
  width: 72px;
`

export const linkForm: Css = css`
  &:has(#mode option[value="single"]:checked) [data-modes]:not([data-modes~="single"]),
  &:has(#mode option[value="ab"]:checked) [data-modes]:not([data-modes~="ab"]),
  &:has(#mode option[value="rules"]:checked) [data-modes]:not([data-modes~="rules"]) {
    display: none;
  }
  &:has(#mode option[value="ab"]:checked)
    [data-variant]:has(input[type="checkbox"]:not(:checked))
    input:not([type="checkbox"]),
  &:has(#mode option[value="rules"]:checked)
    [data-rule]:has(input[type="checkbox"]:not(:checked))
    input:not([type="checkbox"]) {
    opacity: 0.5;
  }
`
