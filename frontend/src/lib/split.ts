import type { SplitDestinationInput } from '../api/index.ts'

export const MAX_WEIGHT = 100

export type DestinationRow = SplitDestinationInput & { id: number }

export function blankDestination(weight = '50'): SplitDestinationInput {
  return { url: '', weight, enabled: true }
}

export function fallbackWeight(destinations: SplitDestinationInput[]): number {
  const used = destinations
    .filter((destination) => destination.enabled)
    .reduce((sum, destination) => sum + (Number(destination.weight) || 0), 0)
  return MAX_WEIGHT - used
}
