import { type FormEvent, useState } from 'react'
import { z } from 'zod'
import { errorMessage, type FrontendConfig, shortenUrl } from '../api/index.ts'
import { copyText } from '../lib/clipboard.ts'

interface RequestFailure {
  body?: unknown
  status?: number
  message?: string
}

const destinationInput = z
  .string()
  .trim()
  .min(1, { error: 'Paste a destination URL first.' })

export interface ShortenerController {
  longUrl: string
  customSlug: string
  shortUrl: string
  busy: boolean
  copied: boolean
  error: string
  setLongUrl(value: string): void
  setCustomSlug(value: string): void
  submit(event: FormEvent<HTMLFormElement>): Promise<void>
  copy(): Promise<void>
}

export function useShortener(config: FrontendConfig): ShortenerController {
  const [longUrl, setLongUrl] = useState('')
  const [customSlug, setCustomSlug] = useState('')
  const [shortUrl, setShortUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy) return
    const destination = destinationInput.safeParse(longUrl)
    if (!destination.success) {
      setError(destination.error.issues[0]?.message ?? '')
      return
    }

    setBusy(true)
    setCopied(false)
    setError('')
    setShortUrl('')
    try {
      setShortUrl(await shortenUrl({ url: longUrl, customSlug }, config))
    } catch (requestError) {
      const failure = requestError as RequestFailure
      setError(errorMessage(failure.body, failure.status, failure.message))
    } finally {
      setBusy(false)
    }
  }

  async function copy(): Promise<void> {
    try {
      await copyText(shortUrl)
      setCopied(true)
    } catch (copyError) {
      setError((copyError as Error).message || 'Could not copy the short URL.')
    }
  }

  return {
    longUrl,
    customSlug,
    shortUrl,
    busy,
    copied,
    error,
    setLongUrl,
    setCustomSlug,
    submit,
    copy,
  }
}
