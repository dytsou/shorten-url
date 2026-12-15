import type { RandomKeySettings } from '../../../shared/crypto.ts'
import { randomString, sha512Hex } from '../../../shared/crypto.ts'
import { logError, traceSpan } from '../../../shared/observability.ts'
import type { WorkerSettings } from '../../../shared/types.ts'

export type SaveErrorCode = 'CUSTOM_SLUG_EXISTS' | 'KV_ERROR'
export type SaveResult = [SaveErrorCode | undefined, string | null]

type KvSettings = RandomKeySettings & Pick<WorkerSettings, 'unique_link'>

export function createKvStore({
  worker,
  kv,
}: {
  worker: KvSettings
  kv: KVNamespace
}): KvStore {
  async function saveUrl(
    url: string,
    customSlug: string | null = null,
  ): Promise<SaveResult> {
    return traceSpan('kv.save', async (span): Promise<SaveResult> => {
      if (span.isTraced)
        span.setAttribute('kv.custom_slug', Boolean(customSlug))
      try {
        const key = customSlug || randomString(worker)
        const existing = await kv.get(key)

        if (existing === null) {
          await kv.put(key, url)
          return [undefined, key]
        }
        if (customSlug) {
          return ['CUSTOM_SLUG_EXISTS', null]
        }
        return saveUrl(url)
      } catch (error) {
        logError('kv.save_failed', error)
        return ['KV_ERROR', null]
      }
    })
  }

  async function findUrlKeyByHash(urlHash: string): Promise<string | null> {
    return (await kv.get(urlHash)) || null
  }

  async function resolveShortKey(
    longUrl: string,
    customSlug?: string | null,
  ): Promise<SaveResult> {
    return traceSpan('kv.resolve', async (span): Promise<SaveResult> => {
      if (span.isTraced) span.setAttribute('kv.unique_link', worker.unique_link)
      if (worker.unique_link && !customSlug) {
        const urlHash = sha512Hex(longUrl)
        const existingKey = await findUrlKeyByHash(urlHash)
        if (existingKey) {
          return [undefined, existingKey]
        }
        const [errorCode, key] = await saveUrl(longUrl)
        if (errorCode === undefined && key !== null) await kv.put(urlHash, key)
        return [errorCode, key]
      }
      return saveUrl(longUrl, customSlug ?? null)
    })
  }

  return { saveUrl, findUrlKeyByHash, resolveShortKey }
}

export interface KvStore {
  saveUrl(url: string, customSlug?: string | null): Promise<SaveResult>
  findUrlKeyByHash(urlHash: string): Promise<string | null>
  resolveShortKey(
    longUrl: string,
    customSlug?: string | null,
  ): Promise<SaveResult>
}
