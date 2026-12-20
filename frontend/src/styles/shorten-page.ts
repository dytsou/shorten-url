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

export const fieldHeader: ReturnType<typeof css> = css`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  align-items: center;
  justify-content: space-between;
`

export const advancedToggle: ReturnType<typeof css> = css`
  position: relative;
  display: inline-flex;
  gap: 0.7rem;
  align-items: center;
  justify-self: start;
  color: var(--ink);
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  & input {
    position: absolute;
    width: 1px;
    height: 1px;
    min-height: 0;
    margin: 0;
    padding: 0;
    border: 0;
    opacity: 0;
  }
  & > [data-track] {
    position: relative;
    flex: 0 0 40px;
    width: 40px;
    height: 22px;
    border-radius: 999px;
    background: #c9d1cc;
    transition: background 180ms ease;
  }
  & > [data-track]::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    transition: transform 180ms ease;
  }
  & input:checked + [data-track] {
    background: var(--atlas-red);
  }
  & input:checked + [data-track]::after {
    transform: translateX(18px);
  }
  & input:focus-visible + [data-track] {
    outline: 2px solid rgba(19, 132, 95, 0.55);
    outline-offset: 2px;
  }
`

export const sectionLabel: ReturnType<typeof css> = css`
  color: var(--ink);
  font-size: 0.86rem;
  font-weight: 600;
`

export const splitBlock: ReturnType<typeof css> = css`
  display: grid;
  gap: 0.75rem;
  margin: 0;
  min-width: 0;
`

export const destinationRow: ReturnType<typeof css> = css`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  & > input[type="url"] {
    flex: 1 1 220px;
    min-width: 0;
  }
  & > input[type="text"] {
    flex: 0 0 170px;
    min-width: 0;
  }
  & > [data-weight] {
    flex: 0 0 96px;
    width: 96px;
  }
  & > output[data-over] {
    color: var(--atlas-red-dark);
    border-color: var(--atlas-red);
  }
  & > output {
    flex: 0 0 96px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    min-height: 42px;
    padding: 0 0.9rem;
    border: 1px solid var(--line);
    border-radius: 4px;
    color: var(--muted);
    background: #f7f9f8;
    font-size: 0.9rem;
  }
`

export const destinationOn: ReturnType<typeof css> = css`
  display: inline-flex;
  gap: 0.35rem;
  align-items: center;
  color: var(--ink-soft);
  font-size: 0.86rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  & input[type="checkbox"] {
    width: 16px;
    height: 16px;
    min-height: 0;
    margin: 0;
    padding: 0;
    accent-color: var(--atlas-red);
  }
`

export const addDestinationRow: ReturnType<typeof css> = css`
  display: flex;
  justify-content: flex-start;
`

export const selectInput: ReturnType<typeof css> = css`
  width: 100%;
  min-height: 42px;
  padding: 0 0.9rem;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: var(--ink);
  background: #fff;
  font: inherit;
`

export const weightField: ReturnType<typeof css> = css`
  display: flex;
  align-items: center;
  min-height: 42px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: #fff;
  cursor: text;
  &:focus-within {
    border-color: var(--atlas-red);
    box-shadow: 0 0 0 3px rgba(201, 81, 66, 0.08);
  }
  & input {
    flex: 1;
    width: 100%;
    min-width: 0;
    min-height: 0;
    padding: 0 0 0 0.9rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    outline: none;
    text-align: right;
    appearance: textfield;
  }
  & input::-webkit-outer-spin-button,
  & input::-webkit-inner-spin-button {
    margin: 0;
    appearance: none;
  }
  & input:hover,
  & input:focus,
  & input:focus-visible {
    border: 0;
    background: transparent;
    box-shadow: none;
    outline: none;
  }
  & > span {
    padding: 0 0.9rem 0 0.35rem;
    color: var(--muted);
    user-select: none;
  }
`
