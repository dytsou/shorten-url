import { css } from 'hono/css'

export const muted: ReturnType<typeof css> = css`
  color: var(--muted);
`

export const adminPage: ReturnType<typeof css> = css`
  display: grid;
  gap: 1rem;
  max-width: 1000px;
  margin: 0 auto;
`

export const adminTable: ReturnType<typeof css> = css`
  width: 100%;
  border-collapse: collapse;
  background: var(--surface);
  border-radius: 8px;
  & th,
  & td {
    text-align: left;
    vertical-align: top;
    padding: 8px;
    border-bottom: 1px solid #e4e4df;
    font-size: 14px;
  }
  & th {
    color: var(--muted);
    font-weight: 600;
  }
`

export const disabledRow: ReturnType<typeof css> = css`
  & td {
    background: #e4e4df;
    color: #6b6b65;
  }
`

export const statusOn: ReturnType<typeof css> = css`
  color: #1d6b32;
`

export const statusOff: ReturnType<typeof css> = css`
  color: #8a1c1c;
`

export const typeTag: ReturnType<typeof css> = css`
  display: inline-block;
  margin-bottom: 4px;
  padding: 0 6px;
  border: 1px solid #8a8a84;
  border-radius: 4px;
  color: #3a3a36;
  font-size: 12px;
  font-weight: 600;
`

export const actionCell: ReturnType<typeof css> = css`
  white-space: nowrap;
  & button {
    margin-left: 8px;
  }
`

export const adminButton: ReturnType<typeof css> = css`
  padding: 8px 14px;
  font: inherit;
  font-weight: 600;
  border: 1px solid transparent;
  border-radius: 6px;
  background: #1c1c1a;
  color: #f6f6f4;
  cursor: pointer;
  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`

export const secondaryButton: ReturnType<typeof css> = css`
  background: #fff;
  color: #1c1c1a;
  border-color: #8a8a84;
`

export const dangerButton: ReturnType<typeof css> = css`
  background: #8a1c1c;
  color: #fff;
`

export const pager: ReturnType<typeof css> = css`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  & a {
    color: inherit;
  }
`

export const notice: ReturnType<typeof css> = css`
  margin: 0;
  padding: 10px 12px;
  border-radius: 6px;
  background: #e4f1e6;
`

export const problemNotice: ReturnType<typeof css> = css`
  margin: 0;
  padding: 10px 12px;
  border-radius: 6px;
  background: #f7dada;
  color: #7a1313;
`

// Floats above the page so it stays in view while the list is scrolled.
export const popout: ReturnType<typeof css> = css`
  position: fixed;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  width: min(560px, calc(100% - 32px));
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
`

export const switchCard: ReturnType<typeof css> = css`
  display: flex;
  gap: 16px;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 16px;
`
