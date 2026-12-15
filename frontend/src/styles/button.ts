import { css } from 'hono/css'

const base = css`
  display: inline-flex;
  min-height: 42px;
  gap: 0.75rem;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 0.55rem 0.9rem;
  font-family: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: normal;
  text-decoration: none;
  text-transform: none;
  box-shadow: none;
  transition:
    transform 180ms ease,
    color 180ms ease,
    background 180ms ease,
    border-color 180ms ease,
    box-shadow 180ms ease;
  &:not(:disabled):hover {
    transform: none;
    box-shadow: none;
  }
`

export const buttonPrimary: ReturnType<typeof css> = css`
  ${base};
  color: #fff;
  background: var(--atlas-red);
  &:not(:disabled):hover {
    background: var(--atlas-red-dark);
  }
`

export const buttonDark: ReturnType<typeof css> = css`
  ${base};
  color: var(--surface);
  background: var(--ink);
  border-color: var(--ink);
  &:not(:disabled):hover {
    background: var(--atlas-blue-deep);
    border-color: var(--atlas-blue-deep);
  }
`

export const buttonQuiet: ReturnType<typeof css> = css`
  ${base};
  color: var(--ink-soft);
  background: transparent;
  border-color: var(--line);
  &:not(:disabled):hover {
    color: var(--atlas-red-dark);
    border-color: var(--atlas-red);
    background: rgba(201, 81, 66, 0.045);
  }
`

export const buttonWide: ReturnType<typeof css> = css`
  width: auto;
  min-width: 126px;
  @media (max-width: 620px) {
    width: 100%;
  }
`
