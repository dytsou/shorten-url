import type { z } from 'zod'

export function addIssue(ctx: z.RefinementCtx, message: string): void {
  ctx.addIssue({ code: 'custom', message })
}

export function collectIssues(
  schema: z.ZodType,
  value: unknown,
  errors: string[],
): boolean {
  const parsed = schema.safeParse(value)
  if (parsed.success) return true
  errors.push(...parsed.error.issues.map((issue) => issue.message))
  return false
}

export function collectFirstIssue(
  schema: z.ZodType,
  value: unknown,
  errors: string[],
): boolean {
  const parsed = schema.safeParse(value)
  if (parsed.success) return true
  errors.push(parsed.error.issues[0]?.message ?? 'Invalid value')
  return false
}
