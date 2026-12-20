import type { RandomKeySettings } from '../../../shared/crypto.ts'
import { randomString, sha512Hex } from '../../../shared/crypto.ts'
import type { LinkStore } from '../../../shared/link/index.ts'
import { logError, traceSpan } from '../../../shared/observability.ts'
import type { WorkerSettings } from '../../../shared/types.ts'

export type SaveErrorCode = 'CUSTOM_SLUG_EXISTS' | 'KV_ERROR'
export type SaveResult = [SaveErrorCode | undefined, string | null]

export type LinkRepositorySettings = RandomKeySettings &
  Pick<WorkerSettings, 'unique_link'>

export class LinkRepository {
  readonly store: LinkStore
  readonly worker: LinkRepositorySettings

  constructor(store: LinkStore, worker: LinkRepositorySettings) {
    this.store = store
    this.worker = worker
  }

  async saveUrl(
    url: string,
    customSlug: string | null = null,
  ): Promise<SaveResult> {
    return traceSpan('kv.save', async (span): Promise<SaveResult> => {
      if (span.isTraced)
        span.setAttribute('kv.custom_slug', Boolean(customSlug))
      try {
        const key = customSlug || randomString(this.worker)
        const existing = await this.store.get(key)

        if (existing === null) {
          await this.store.put(key, url)
          return [undefined, key]
        }
        if (customSlug) {
          return ['CUSTOM_SLUG_EXISTS', null]
        }
        return this.saveUrl(url)
      } catch (error) {
        logError('kv.save_failed', error)
        return ['KV_ERROR', null]
      }
    })
  }

  async findUrlKeyByHash(urlHash: string): Promise<string | null> {
    return (await this.store.get(urlHash)) || null
  }

  async resolveShortKey(
    longUrl: string,
    customSlug?: string | null,
  ): Promise<SaveResult> {
    return traceSpan('kv.resolve', async (span): Promise<SaveResult> => {
      if (span.isTraced)
        span.setAttribute('kv.unique_link', this.worker.unique_link)
      if (this.worker.unique_link && !customSlug) {
        const urlHash = sha512Hex(longUrl)
        const existingKey = await this.findUrlKeyByHash(urlHash)
        if (existingKey) {
          return [undefined, existingKey]
        }
        const [errorCode, key] = await this.saveUrl(longUrl)
        if (errorCode === undefined && key !== null) {
          await this.store.put(urlHash, key)
        }
        return [errorCode, key]
      }
      return this.saveUrl(longUrl, customSlug ?? null)
    })
  }
}
