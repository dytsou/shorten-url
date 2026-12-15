export function originHost(origin: string): string {
  try {
    return new URL(origin).host
  } catch {
    return origin
  }
}
