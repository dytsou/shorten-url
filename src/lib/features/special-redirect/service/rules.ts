import { z } from 'zod'
import { HTTP_PROTOCOLS } from '../../../shared/constants.ts'

const PARAMETER_PATTERN = /:([A-Za-z]\w*)/g
const PARAMETER_NAME = /^[A-Za-z]\w*$/
const SAFE_PATH_PARAMETER = String.raw`([\w-]+)`

export interface SpecialRedirectRule {
  sourcePath: string
  pathRegex: RegExp
  captureNames: string[]
  destination: string
  targetUsesSuffix: boolean
}

const RULES_REQUIRED = 'SPECIAL_REDIRECT_RULES is required'
const RULES_NOT_EMPTY =
  'SPECIAL_REDIRECT_RULES must be a non-empty array of [path, url] pairs'

const rulesText = z
  .string({ error: RULES_REQUIRED })
  .refine((text) => text.trim() !== '', { error: RULES_REQUIRED })

const ruleEntries = z
  .array(z.unknown(), { error: RULES_NOT_EMPTY })
  .min(1, { error: RULES_NOT_EMPTY })

const rulePair = z.tuple([z.string(), z.string()])

const sourcePath = z
  .string()
  .refine(
    (path) =>
      path.startsWith('/') &&
      !path.startsWith('//') &&
      !path.includes('?') &&
      !path.includes('#'),
    { error: 'path must be an absolute pathname' },
  )

const pathSegment = z
  .string()
  .refine((segment) => segment !== '' && segment !== '.' && segment !== '..', {
    error: 'path contains an invalid segment',
  })

const PARAMETER_MESSAGE = 'has an invalid or duplicate path parameter'
const parameterNames = z
  .array(z.string().regex(PARAMETER_NAME, { error: PARAMETER_MESSAGE }))
  .refine((names) => new Set(names).size === names.length, {
    error: PARAMETER_MESSAGE,
  })

function ruleError(ruleIndex: number, message: string): Error {
  return new Error(`Rule ${ruleIndex + 1} ${message}`)
}

function parseOrThrow<T>(
  schema: z.ZodType<T>,
  value: unknown,
  ruleIndex: number,
): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    throw ruleError(ruleIndex, parsed.error.issues[0]?.message ?? 'is invalid')
  }
  return parsed.data
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

function parseRuleEntries(value: unknown): unknown[] {
  parseOrRaise(rulesText, value)
  let entries: unknown
  try {
    entries = JSON.parse(value as string)
  } catch {
    throw new Error('SPECIAL_REDIRECT_RULES must contain valid JSON')
  }
  parseOrRaise(ruleEntries, entries)
  return entries as unknown[]
}

function parseOrRaise(schema: z.ZodType, value: unknown): void {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message)
}

function pathSegments(normalizedPath: string, ruleIndex: number): string[] {
  const segments =
    normalizedPath === '/' ? [] : normalizedPath.slice(1).split('/')
  for (const segment of segments) {
    parseOrThrow(pathSegment, segment, ruleIndex)
  }
  return segments
}

function compileSourcePattern(
  segments: string[],
  ruleIndex: number,
): { patterns: string[]; parameterNames: Set<string> } {
  const names = segments
    .filter((segment) => segment.startsWith(':'))
    .map((segment) => segment.slice(1))
  parseOrThrow(parameterNames, names, ruleIndex)
  const patterns = segments.map((segment) =>
    segment.startsWith(':') ? SAFE_PATH_PARAMETER : escapeRegExp(segment),
  )
  return { patterns, parameterNames: new Set(names) }
}

function destinationSchema(names: Set<string>) {
  return z.string().superRefine((destination, ctx) => {
    if (!destination) {
      ctx.addIssue({ code: 'custom', message: 'destination must be a URL' })
      return
    }
    for (const match of destination.matchAll(PARAMETER_PATTERN)) {
      const name = match[1]
      if (!name || !names.has(name)) {
        ctx.addIssue({
          code: 'custom',
          message: `destination uses unknown parameter :${name}`,
        })
        return
      }
    }
    const sample = destination.replace(PARAMETER_PATTERN, 'sample')
    let parsed: URL
    try {
      parsed = new URL(sample)
    } catch {
      ctx.addIssue({
        code: 'custom',
        message: 'destination must be an absolute HTTP(S) URL',
      })
      return
    }
    if (
      !HTTP_PROTOCOLS.has(parsed.protocol) ||
      parsed.username ||
      parsed.password
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'destination must be a safe HTTP(S) URL',
      })
    }
  })
}

function validateDestination(
  destination: string,
  names: Set<string>,
  ruleIndex: number,
): boolean {
  parseOrThrow(destinationSchema(names), destination, ruleIndex)
  const targetParameters = [...destination.matchAll(PARAMETER_PATTERN)].map(
    (match) => match[1],
  )
  return targetParameters.includes('suffix')
}

export function parseSpecialRedirectRules(
  value: unknown,
): SpecialRedirectRule[] {
  const entries = parseRuleEntries(value)
  const seenPaths = new Set<string>()
  return entries.map((entry: unknown, ruleIndex): SpecialRedirectRule => {
    const [path, destination] = parseOrThrow(rulePair, entry, ruleIndex)
    parseOrThrow(sourcePath, path, ruleIndex)

    const normalizedPath = path === '/' ? '/' : path.replace(/\/$/, '')
    if (seenPaths.has(normalizedPath)) {
      throw ruleError(ruleIndex, `duplicates path ${normalizedPath}`)
    }
    seenPaths.add(normalizedPath)

    const segments = pathSegments(normalizedPath, ruleIndex)
    const { patterns, parameterNames: names } = compileSourcePattern(
      segments,
      ruleIndex,
    )
    const targetUsesSuffix = validateDestination(destination, names, ruleIndex)
    const pathRegex = new RegExp(
      `^/${patterns.join('/')}${segments.length ? '/?' : ''}$`,
    )
    const captureNames = segments
      .filter((segment) => segment.startsWith(':'))
      .map((segment) => segment.slice(1))
    return {
      sourcePath: normalizedPath,
      pathRegex,
      captureNames,
      destination,
      targetUsesSuffix,
    }
  })
}

export function redirectForSpecialRule(
  request: Request,
  rules: readonly SpecialRedirectRule[],
): Response | null {
  const requestUrl = new URL(request.url)
  for (const rule of rules) {
    const match = rule.pathRegex.exec(requestUrl.pathname)
    if (!match) continue

    const parameters: Record<string, string | undefined> = Object.fromEntries(
      rule.captureNames.map((name, index) => [name, match[index + 1]]),
    )
    const destination = rule.destination.replace(
      PARAMETER_PATTERN,
      (_placeholder, name: string) =>
        encodeURIComponent(parameters[name] ?? ''),
    )
    const targetUrl = new URL(destination)

    if (!rule.targetUsesSuffix && parameters.suffix) {
      targetUrl.pathname = `${targetUrl.pathname.replace(/\/?$/, '/')}${encodeURIComponent(parameters.suffix)}`
    }

    for (const [name, value] of requestUrl.searchParams) {
      targetUrl.searchParams.append(name, value)
    }
    return Response.redirect(targetUrl.href, 302)
  }
  return null
}
