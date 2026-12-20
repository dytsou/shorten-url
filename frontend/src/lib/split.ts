import type { IpRuleInput, SplitDestinationInput } from '../api/index.ts'

export const MAX_WEIGHT = 100

export type DestinationRow = SplitDestinationInput & { id: number }

export type IpRuleRow = IpRuleInput & { id: number }

export function blankDestination(weight = '50'): SplitDestinationInput {
  return { url: '', weight, enabled: true }
}

export function blankRule(): IpRuleInput {
  return { cidr: '', url: '', enabled: true }
}

export function enabledWeightTotal(
  destinations: SplitDestinationInput[],
): number {
  return destinations
    .filter((destination) => destination.enabled)
    .reduce((sum, destination) => sum + (Number(destination.weight) || 0), 0)
}

export function fallbackWeight(destinations: SplitDestinationInput[]): number {
  return MAX_WEIGHT - enabledWeightTotal(destinations)
}

export function isOverweight(destinations: SplitDestinationInput[]): boolean {
  return enabledWeightTotal(destinations) > MAX_WEIGHT
}
