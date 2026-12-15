import { css } from 'hono/css'

export const appShell: ReturnType<typeof css> = css`
  position: relative;
  z-index: 1;
  width: min(1240px, calc(100% - 40px));
  min-height: 100vh;
  margin: 0 auto;
  @media (max-width: 620px) {
    width: min(100% - 28px, 600px);
  }
`

export const mainContent: ReturnType<typeof css> = css`
  padding: 28px 0 20px;
  @media (max-width: 620px) {
    padding-top: 22px;
  }
`
