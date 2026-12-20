import { css } from 'hono/css'

export const resultCard: ReturnType<typeof css> = css`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 0;
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-left: 1px solid var(--line);
  border-radius: 4px;
  color: var(--ink);
  background: var(--surface);
  box-shadow: none;
  @media (max-width: 620px) {
    align-items: flex-start;
    flex-direction: column;
  }
`

export const eyebrow: ReturnType<typeof css> = css`
  margin: 0 0 0.35rem;
  color: var(--muted);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  line-height: 1.4;
`

export const resultUrl: ReturnType<typeof css> = css`
  display: inline-block;
  max-width: min(560px, 65vw);
  overflow: hidden;
  color: var(--atlas-red-dark);
  font-family: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  @media (max-width: 620px) {
    max-width: calc(100vw - 64px);
  }
`

export const resultActions: ReturnType<typeof css> = css`
  display: flex;
  flex-shrink: 0;
  gap: 0.45rem;
  @media (max-width: 620px) {
    width: 100%;
    & > * {
      flex: 1;
    }
  }
`
