import { css } from 'hono/css'

export const shortenPage: ReturnType<typeof css> = css`
  display: grid;
  max-width: 600px;
  gap: 1rem;
  margin: 0 auto;
`

export const pageHeading: ReturnType<typeof css> = css`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  & h1 {
    margin: 0;
    color: var(--ink);
    font-family: inherit;
    font-size: 1.55rem;
    font-weight: 650;
    letter-spacing: normal;
    line-height: 1.25;
  }
  & p {
    margin: 0.35rem 0 0;
    color: var(--muted);
    font-size: 0.9rem;
    line-height: 1.45;
  }
  @media (max-width: 620px) {
    flex-direction: column;
    gap: 0.35rem;
  }
`

export const shortenCard: ReturnType<typeof css> = css`
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--surface);
  box-shadow: none;
`

export const fieldGroup: ReturnType<typeof css> = css`
  display: grid;
  gap: 0.4rem;
  margin: 0;
  min-width: 0;
  & label {
    color: var(--ink);
    font-size: 0.86rem;
    font-weight: 600;
    letter-spacing: normal;
    text-transform: none;
  }
`

export const labelNote: ReturnType<typeof css> = css`
  color: var(--muted-light);
  font-size: 0.63rem;
  font-weight: 400;
  letter-spacing: 0;
  text-transform: lowercase;
`

export const fieldHelp: ReturnType<typeof css> = css`
  margin: 0;
  color: var(--muted);
  font-size: 0.78rem;
  line-height: 1.45;
`

export const formActions: ReturnType<typeof css> = css`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  & > button {
    align-self: flex-end;
  }
`

export const slugInput: ReturnType<typeof css> = css`
  display: grid;
  align-items: center;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: #fff;
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease;
  &:focus-within {
    border-color: var(--atlas-red);
    box-shadow: 0 0 0 2px rgba(19, 132, 95, 0.12);
  }
  & input {
    border: 1px solid var(--line);
    border-radius: 4px;
    background: #fff;
    box-shadow: none;
  }
  & input:hover,
  & input:focus {
    border: 0;
    background: #fff;
    box-shadow: none;
  }
`

export const slugPrefix: ReturnType<typeof css> = css`
  min-width: 0;
  padding: 0.4rem 0.65rem;
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  background: #f7f9f8;
  font-size: 0.76rem;
  font-weight: 400;
  overflow-wrap: anywhere;
`
