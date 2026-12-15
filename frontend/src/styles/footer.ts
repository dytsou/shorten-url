import { css } from 'hono/css'

export const appFooter: ReturnType<typeof css> = css`
  max-width: 600px;
  margin: 22px auto 0;
  padding: 22px 0 8px;
  color: var(--muted);
  text-align: center;
  & nav {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 20px;
    margin-bottom: 10px;
  }
  & a {
    color: inherit;
    font-size: 0.88rem;
    text-decoration: none;
    &:hover {
      text-decoration: underline;
    }
  }
  & p {
    margin: 0;
    font-size: 0.8rem;
    line-height: 1.5;
  }
  & p a {
    text-decoration: underline;
  }
`
