import { css } from 'hono/css'
import type { Css } from './types.ts'

export const switchToggle: Css = css`
  position: relative;
  display: inline-block;
  flex: 0 0 72px;
  width: 72px;
  height: 26px;
  margin: 0;
  font-weight: 400;
  & input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  & span {
    position: absolute;
    inset: 0;
    border-radius: 999px;
    background: #6b6b65;
    pointer-events: none;
    transition: background 0.15s;
  }
  & span::before {
    content: "OFF";
    position: absolute;
    top: 0;
    right: 9px;
    line-height: 26px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #fff;
  }
  & span::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }
  & input:checked + span {
    background: #1d6b32;
  }
  & input:checked + span::before {
    content: "ON";
    left: 9px;
    right: auto;
  }
  & input:checked + span::after {
    transform: translateX(46px);
  }
  & input:disabled {
    cursor: default;
  }
  & input:focus-visible + span {
    outline: 2px solid #1d6b32;
    outline-offset: 2px;
  }
`
