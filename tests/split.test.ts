import { describe, expect, it } from 'vitest'
import {
  enabledWeightTotal,
  fallbackWeight,
} from '../frontend/src/lib/split.ts'

function destination(weight: string, enabled = true) {
  return { url: 'https://a.example/', weight, enabled }
}

describe('A/B weights on the shorten page', () => {
  it('gives the fallback the weight the enabled destinations leave unused', () => {
    expect(fallbackWeight([destination('50'), destination('30')])).toBe(20)
  })

  it('leaves turned-off destinations out of the total', () => {
    const rows = [destination('50'), destination('80', false)]
    expect(enabledWeightTotal(rows)).toBe(50)
    expect(fallbackWeight(rows)).toBe(50)
  })

  it('counts a blank or non-numeric weight as zero', () => {
    expect(enabledWeightTotal([destination(''), destination('abc')])).toBe(0)
  })

  it('leaves no fallback weight at exactly 100%', () => {
    expect(fallbackWeight([destination('60'), destination('40')])).toBe(0)
  })
})
