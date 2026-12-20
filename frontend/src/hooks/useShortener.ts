import { type FormEvent, useRef, useState } from 'react'
import { z } from 'zod'
import {
  errorMessage,
  type FrontendConfig,
  type SplitDestinationInput,
  shortenUrl,
} from '../api/index.ts'
import { copyText } from '../lib/clipboard.ts'
import {
  blankDestination,
  type DestinationRow,
  fallbackWeight,
} from '../lib/split.ts'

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
  advanced: boolean
  destinations: DestinationRow[]
  fallback: string
  setLongUrl(value: string): void
  setCustomSlug(value: string): void
  setAdvanced(value: boolean): void
  updateDestination(index: number, patch: Partial<SplitDestinationInput>): void
  addDestination(): void
  removeDestination(index: number): void
  setFallback(value: string): void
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
  const [advanced, setAdvanced] = useState(false)
  const nextDestinationId = useRef(1)
  const [destinations, setDestinations] = useState<DestinationRow[]>(() => [
    { ...blankDestination(), id: 0 },
  ])
  const [fallback, setFallback] = useState('')

  function updateDestination(
    index: number,
    patch: Partial<SplitDestinationInput>,
  ): void {
    setDestinations((current) =>
      current.map((destination, position) =>
        position === index ? { ...destination, ...patch } : destination,
      ),
    )
  }

  function addDestination(): void {
    const id = nextDestinationId.current
    nextDestinationId.current += 1
    setDestinations((current) => [
      ...current,
      {
        ...blankDestination(String(Math.max(fallbackWeight(current), 1))),
        id,
      },
    ])
  }

  function removeDestination(index: number): void {
    setDestinations((current) =>
      current.filter((_, position) => position !== index),
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy) return
    if (!advanced) {
      const destination = destinationInput.safeParse(longUrl)
      if (!destination.success) {
        setError(destination.error.issues[0]?.message ?? '')
        return
      }
    }

    setBusy(true)
    setCopied(false)
    setError('')
    setShortUrl('')
    try {
      setShortUrl(
        await shortenUrl(
          {
            url: longUrl,
            customSlug,
            split: advanced ? { destinations, fallback } : null,
          },
          config,
        ),
      )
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
    advanced,
    destinations,
    fallback,
    setLongUrl,
    setCustomSlug,
    setAdvanced,
    updateDestination,
    addDestination,
    removeDestination,
    setFallback,
    submit,
    copy,
  }
}
