import { escapeToBuffer } from 'hono/utils/html'

export function escapeHtml(value: unknown): string {
  const buffer: string[] = ['']
  escapeToBuffer(String(value), buffer)
  return buffer[0] ?? ''
}
