import { z } from 'zod'
import { traceSpan } from './observability.ts'
import type { Endpoints, WorkerSettings } from './types.ts'

const safeDestination = z.string().refine((url) => {
  try {
    const parsed = new URL(url)
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.username &&
      !parsed.password &&
      !parsed.hash
    )
  } catch {
    return false
  }
})

export function isSafeDestination(url: unknown): url is string {
  return safeDestination.safeParse(url).success
}

export async function isUrlSafe(
  url: string,
  worker: Pick<WorkerSettings, 'safe_browsing_api_key'>,
  endpoints: Pick<Endpoints, 'safeBrowsing'>,
): Promise<boolean> {
  return traceSpan('safe_browsing.check', async () => {
    const body = JSON.stringify({
      client: { clientId: 'Url-Shorten-Worker', clientVersion: '1.0.7' },
      threatInfo: {
        threatTypes: [
          'MALWARE',
          'SOCIAL_ENGINEERING',
          'POTENTIALLY_HARMFUL_APPLICATION',
          'UNWANTED_SOFTWARE',
        ],
        platformTypes: ['ANY_PLATFORM'],
        threatEntryTypes: ['URL'],
        threatEntries: [{ url }],
      },
    })

    const response = await fetch(
      `${endpoints.safeBrowsing}?key=${worker.safe_browsing_api_key}`,
      {
        method: 'POST',
        body,
        redirect: 'follow',
      },
    )
    const result: Record<string, unknown> = await response.json()
    return Object.keys(result).length === 0
  })
}
