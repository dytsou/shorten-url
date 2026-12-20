import type { JSX } from 'hono/jsx/jsx-runtime'
import { parseLinkValue } from '../../../shared/link/index.ts'
import {
  RulesDetails,
  SingleDetails,
  SplitDetails,
} from './components/LinkDetails.tsx'

// A tag is shown above the destinations only for links that are not single.
export function describeLink(value: string): {
  tag: string | null
  body: JSX.Element
  enabled: boolean
} {
  const link = parseLinkValue(value)
  if (link.type === 'single') {
    return {
      tag: null,
      body: <SingleDetails url={link.url} />,
      enabled: link.enabled,
    }
  }
  if (link.type === 'split') {
    return {
      tag: 'A/B split',
      body: <SplitDetails variants={link.variants} fallback={link.fallback} />,
      enabled: link.enabled,
    }
  }
  return {
    tag: 'IP rules',
    body: <RulesDetails rules={link.rules} fallback={link.fallback} />,
    enabled: link.enabled,
  }
}
