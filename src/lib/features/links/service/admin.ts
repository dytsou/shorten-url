import { z } from 'zod'
import { sha512Hex } from '../../../shared/crypto.ts'
import { HASH_KEY } from '../../../shared/link/constants.ts'
import {
  encodeLinkValue,
  type LinkStore,
  type ParsedLink,
  parseLinkValue,
} from '../../../shared/link/index.ts'
import type { WorkerSettings } from '../../../shared/types.ts'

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

export function isShortLinkKey(
  name: string,
  worker: Pick<WorkerSettings, 'max_custom_slug_length'>,
): boolean {
  return z
    .string()
    .max(worker.max_custom_slug_length)
    .refine((key) => !HASH_KEY.test(key))
    .safeParse(name).success
}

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
