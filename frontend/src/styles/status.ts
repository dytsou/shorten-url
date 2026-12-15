import { css } from 'hono/css'

export const status: ReturnType<typeof css> = css`
  margin: 0;
  color: var(--muted);
  font-size: 0.86rem;
  line-height: 1.5;
`

export const statusError: ReturnType<typeof css> = css`
  ${status};
  color: var(--atlas-red-dark);
`
