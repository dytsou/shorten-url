import { randomString, sha512Hex } from '../../../shared/crypto.ts'
import {
  encodeLinkValue,
  type LinkStore,
  type ParsedLink,
  parseLinkValue,
} from '../../../shared/link/index.ts'
import type { WorkerSettings } from '../../../shared/types.ts'
import { isValidCustomSlug } from '../../../shared/validate.ts'
import { type Draft, encodeDraft, isShortLinkKey } from '../domain/draft.ts'

export const LINK_PAGE_SIZE = 50
export const MISSING_LINK = 'That link no longer exists.'

export interface LinkRow {
  key: string
  value: string
}

export interface LinkListing {
  rows: LinkRow[]
  nextCursor: string
}

export type SaveOutcome =
  | { ok: true; key: string }
  | { ok: false; key: string; error: string; status: number }

export class LinkAdmin {
  readonly store: LinkStore
  readonly worker: WorkerSettings

  constructor(store: LinkStore, worker: WorkerSettings) {
    this.store = store
    this.worker = worker
  }

  async listLinks(cursor: string): Promise<LinkListing> {
    const listed = await this.store.list({
      limit: LINK_PAGE_SIZE,
      cursor: cursor || undefined,
    })
    const rows: LinkRow[] = []
    for (const key of listed.names.filter((name) =>
      isShortLinkKey(name, this.worker),
    )) {
      const value = await this.store.get(key)
      if (value !== null) rows.push({ key, value })
    }
    return { rows, nextCursor: listed.cursor }
  }

  find(key: string): Promise<string | null> {
    return this.store.get(key)
  }

  async save(draft: Draft, editing: boolean): Promise<SaveOutcome> {
    const key = editing ? draft.key : draft.key || randomString(this.worker)
    if (!isValidCustomSlug(key, this.worker)) {
      return {
        ok: false,
        key,
        error: 'Keys use 1 to 50 letters, numbers, hyphens, or underscores.',
        status: 400,
      }
    }
    const existing = await this.store.get(key)
    if (editing && existing === null) {
      return { ok: false, key, error: MISSING_LINK, status: 404 }
    }
    if (!editing && existing !== null) {
      return { ok: false, key, error: 'That key already exists.', status: 409 }
    }

    const enabled = existing === null ? true : parseLinkValue(existing).enabled
    const encoded = encodeDraft(draft, enabled)
    if ('error' in encoded) {
      return { ok: false, key, error: encoded.error, status: 400 }
    }

    if (existing !== null) await this.releaseReverseIndex(existing, key)
    await this.store.put(key, encoded.value)
    return { ok: true, key }
  }

  async remove(key: string): Promise<boolean> {
    const existing = await this.store.get(key)
    if (existing === null) return false
    await this.releaseReverseIndex(existing, key)
    await this.store.delete(key)
    return true
  }

  async toggle(key: string): Promise<{ enabled: boolean } | null> {
    const existing = await this.store.get(key)
    if (existing === null) return null
    const current = parseLinkValue(existing)
    const next = { ...current, enabled: !current.enabled } as ParsedLink
    if (!next.enabled) await this.releaseReverseIndex(existing, key)
    await this.store.put(key, encodeLinkValue(next))
    return { enabled: next.enabled }
  }

  async releaseReverseIndex(value: string, key: string): Promise<void> {
    const link = parseLinkValue(value)
    if (link.type !== 'single') return
    const hash = sha512Hex(link.url)
    if ((await this.store.get(hash)) === key) await this.store.delete(hash)
  }
}
