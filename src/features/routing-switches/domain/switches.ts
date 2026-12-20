import { z } from 'zod'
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

const switchKindSchema = z.enum(
  Object.keys(ROUTING_SWITCHES) as [SwitchKind, ...SwitchKind[]],
)

export function isSwitchKind(value: string): value is SwitchKind {
  return switchKindSchema.safeParse(value).success
}
