import { log } from './observability.ts'
import type { FlagshipDetails, WorkerEnv } from './types.ts'

export interface RoutingSwitch {
  readonly key: string
  readonly label: string
  readonly summary: string
}

export const ROUTING_SWITCHES: {
  readonly ab: RoutingSwitch
  readonly ip: RoutingSwitch
} = Object.freeze({
  ab: Object.freeze({
    key: 'shorten-ab-fallback',
    label: 'A/B test links',
    summary: 'A/B test links split visitors between destinations by weight.',
  }),
  ip: Object.freeze({
    key: 'shorten-ip-fallback',
    label: 'IP routing links',
    summary:
      'IP routing links send visitors to a destination by address range.',
  }),
})

export type SwitchKind = keyof typeof ROUTING_SWITCHES

export const SWITCH_KINDS: readonly SwitchKind[] = Object.freeze(
  Object.keys(ROUTING_SWITCHES) as SwitchKind[],
)

const ROUTE_NORMALLY = Object.freeze({ forceFallback: false })
const ROUTE_TO_FALLBACK = Object.freeze({ forceFallback: true })
const EVALUATION_TIMEOUT_MS = 200

export interface ProviderFlag {
  key: string
  enabled?: unknown
}

export interface SwitchProviderFlag {
  key: string
  description: string
  enabled: boolean
  default_variation: string
  variations: {
    normal: { forceFallback: boolean }
    fallback: { forceFallback: boolean }
  }
  rules: Array<{
    priority: number
    conditions: unknown[]
    serve_variation: string
  }>
}

export interface RoutingSwitches {
  isOn(kind: string): Promise<boolean>
}

export function switchProviderFlag(
  kind: SwitchKind,
  forceFallback: boolean,
): SwitchProviderFlag {
  const { key, label, summary } = ROUTING_SWITCHES[kind]
  return {
    key,
    description: `${label} switch. ${summary} When enabled, every such link serves its fallback.`,
    enabled: forceFallback,
    default_variation: 'normal',
    variations: { normal: ROUTE_NORMALLY, fallback: ROUTE_TO_FALLBACK },
    rules: [{ priority: 1, conditions: [], serve_variation: 'fallback' }],
  }
}

export function switchIsForcedToFallback(
  providerFlags: readonly unknown[],
  kind: SwitchKind,
): boolean {
  const key = ROUTING_SWITCHES[kind].key
  return providerFlags.some((flag) => {
    const candidate = flag as ProviderFlag | null | undefined
    return candidate?.key === key && candidate.enabled === true
  })
}

export function isSwitchKind(value: string): value is SwitchKind {
  return Object.hasOwn(ROUTING_SWITCHES, value)
}

export function createRoutingSwitches({
  env,
  timeoutMs = EVALUATION_TIMEOUT_MS,
}: {
  env?: WorkerEnv
  timeoutMs?: number
}): RoutingSwitches {
  return {
    async isOn(kind: string): Promise<boolean> {
      const binding = env?.FLAGS
      if (
        !isSwitchKind(kind) ||
        typeof binding?.getObjectDetails !== 'function'
      )
        return true
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        const details: FlagshipDetails = await Promise.race([
          binding.getObjectDetails(ROUTING_SWITCHES[kind].key, ROUTE_NORMALLY),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('Routing switch evaluation timed out')),
              timeoutMs,
            )
          }),
        ])
        return details?.value?.forceFallback !== true
      } catch {
        log('warn', 'routing_switch.unavailable', { switch: kind })
        return true
      } finally {
        clearTimeout(timer)
      }
    },
  }
}
