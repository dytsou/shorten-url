import type { SwitchKind } from '../domain/switches.ts'

export interface SwitchRow {
  kind: SwitchKind
  label: string
  summary: string
  forceFallback: boolean
}

export interface PageInput {
  page: string
  linksPage: string
  homePath: string
  switches: SwitchRow[]
  notice: string
  error: string
  loadError: string
}
