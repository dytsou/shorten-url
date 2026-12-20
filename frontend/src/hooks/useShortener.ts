import { type FormEvent, useRef, useState } from 'react'
import {
  type AdvancedInput,
  errorMessage,
  type FrontendConfig,
  type IpRuleInput,
  type SplitDestinationInput,
  shortenUrl,
} from '../api/index.ts'
import { copyText } from '../lib/clipboard.ts'
import {
  hasTypedInput,
  type ShortenRuleInput,
  shortenProblems,
} from '../lib/shortener-rules.ts'
import { slugRules } from '../lib/slug-rules.ts'
import {
  blankDestination,
  blankRule,
  type DestinationRow,
  fallbackWeight,
  type IpRuleRow,
} from '../lib/split.ts'

interface RequestFailure {
  body?: unknown
  status?: number
  message?: string
}

export type AdvancedMode = AdvancedInput['mode']

export interface ShortenerController {
  longUrl: string
  customSlug: string
  shortUrl: string
  busy: boolean
  copied: boolean
  error: string
  problems: string[]
  typed: boolean
  advanced: boolean
  advancedMode: AdvancedMode
  destinations: DestinationRow[]
  rules: IpRuleRow[]
  fallback: string
  setLongUrl(value: string): void
  setCustomSlug(value: string): void
  setAdvanced(value: boolean): void
  setAdvancedMode(mode: AdvancedMode): void
  updateDestination(index: number, patch: Partial<SplitDestinationInput>): void
  addDestination(): void
  removeDestination(index: number): void
  updateRule(index: number, patch: Partial<IpRuleInput>): void
  addRule(): void
  removeRule(index: number): void
  setFallback(value: string): void
  submit(event: FormEvent<HTMLFormElement>): Promise<void>
  copy(): Promise<void>
}

function advancedInput(
  mode: AdvancedMode,
  destinations: DestinationRow[],
  rules: IpRuleRow[],
  fallback: string,
): AdvancedInput {
  if (mode === 'ip') return { mode, rules, fallback }
  return { mode, destinations, fallback }
}

export function useShortener(config: FrontendConfig): ShortenerController {
  const [longUrl, setLongUrl] = useState('')
  const [customSlug, setCustomSlug] = useState('')
  const [shortUrl, setShortUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [advancedMode, setAdvancedMode] = useState<AdvancedMode>('ab')
  const nextRowId = useRef(1)
  const [destinations, setDestinations] = useState<DestinationRow[]>(() => [
    { ...blankDestination(), id: 0 },
  ])
  const [rules, setRules] = useState<IpRuleRow[]>(() => [
    { ...blankRule(), id: 0 },
  ])
  const [fallback, setFallback] = useState('')

  function nextId(): number {
    const id = nextRowId.current
    nextRowId.current += 1
    return id
  }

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
    const id = nextId()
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

  function updateRule(index: number, patch: Partial<IpRuleInput>): void {
    setRules((current) =>
      current.map((rule, position) =>
        position === index ? { ...rule, ...patch } : rule,
      ),
    )
  }

  function addRule(): void {
    const id = nextId()
    setRules((current) => [...current, { ...blankRule(), id }])
  }

  function removeRule(index: number): void {
    setRules((current) => current.filter((_, position) => position !== index))
  }

  const rulesInput: ShortenRuleInput = {
    advanced,
    mode: advancedMode,
    url: longUrl,
    destinations,
    rules,
    fallback,
    slug: customSlug,
    slugRules,
  }
  const problems = shortenProblems(rulesInput)
  const typed = hasTypedInput(rulesInput)

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy) return
    if (problems.length > 0) return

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
            advanced: advanced
              ? advancedInput(advancedMode, destinations, rules, fallback)
              : null,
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
    problems,
    typed,
    advanced,
    advancedMode,
    destinations,
    rules,
    fallback,
    setLongUrl,
    setCustomSlug,
    setAdvanced,
    setAdvancedMode,
    updateDestination,
    addDestination,
    removeDestination,
    updateRule,
    addRule,
    removeRule,
    setFallback,
    submit,
    copy,
  }
}
