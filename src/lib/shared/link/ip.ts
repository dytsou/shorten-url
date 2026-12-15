import ipaddr from 'ipaddr.js'
import type { LinkRule } from './types.ts'

type Address = ipaddr.IPv4 | ipaddr.IPv6

export function parseCidr(
  text: string,
): { address: Address; bits: number } | null {
  const value = String(text).trim()
  try {
    if (value.includes('/')) {
      const [address, bits] = ipaddr.parseCIDR(value)
      return { address, bits }
    }
    const address = ipaddr.parse(value)
    return { address, bits: address.kind() === 'ipv6' ? 128 : 32 }
  } catch {
    return null
  }
}

export function ipMatches(
  ip: string | null | undefined,
  cidrText: string,
): boolean {
  const range = parseCidr(cidrText)
  const candidate = String(ip ?? '')
  if (!range || !ipaddr.isValid(candidate)) return false
  const address = ipaddr.parse(candidate)
  if (address.kind() !== range.address.kind()) return false
  return address.match(range.address, range.bits)
}

export function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') || ''
}

export function matchIpRule(
  rules: LinkRule[],
  fallback: string,
  ip: string,
): string {
  const match = rules.find(
    (rule) => rule.enabled !== false && ipMatches(ip, rule.cidr),
  )
  return match ? match.url : fallback
}
