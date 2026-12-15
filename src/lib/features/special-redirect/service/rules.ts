const PARAMETER_PATTERN = /:([A-Za-z][A-Za-z0-9_]*)/g
const PARAMETER_NAME = /^[A-Za-z][A-Za-z0-9_]*$/
const SAFE_PATH_PARAMETER = '([A-Za-z0-9_-]+)'

export interface SpecialRedirectRule {
  sourcePath: string
  pathRegex: RegExp
  captureNames: string[]
  destination: string
  targetUsesSuffix: boolean
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function ruleError(ruleIndex: number, message: string): Error {
  return new Error(`Rule ${ruleIndex + 1} ${message}`)
}

function parseRuleEntries(value: unknown): unknown[] {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('SPECIAL_REDIRECT_RULES is required')
  }

  let entries: unknown
  try {
    entries = JSON.parse(value)
  } catch {
    throw new Error('SPECIAL_REDIRECT_RULES must contain valid JSON')
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error(
      'SPECIAL_REDIRECT_RULES must be a non-empty array of [path, url] pairs',
    )
  }
  return entries
}

function assertPair(entry: unknown, ruleIndex: number): [string, string] {
  if (
    !Array.isArray(entry) ||
    entry.length !== 2 ||
    entry.some((part) => typeof part !== 'string')
  ) {
    throw ruleError(ruleIndex, 'must be a [path, url] pair')
  }
  return entry as [string, string]
}

function assertSourcePath(sourcePath: string, ruleIndex: number): void {
  if (
    !sourcePath.startsWith('/') ||
    sourcePath.startsWith('//') ||
    sourcePath.includes('?') ||
    sourcePath.includes('#')
  ) {
    throw ruleError(ruleIndex, 'path must be an absolute pathname')
  }
}

function pathSegments(normalizedPath: string, ruleIndex: number): string[] {
  const segments =
    normalizedPath === '/' ? [] : normalizedPath.slice(1).split('/')
  if (
    segments.some((segment) => !segment || segment === '.' || segment === '..')
  ) {
    throw ruleError(ruleIndex, 'path contains an invalid segment')
  }
  return segments
}

function compileSourcePattern(
  segments: string[],
  ruleIndex: number,
): { patterns: string[]; parameterNames: Set<string> } {
  const parameterNames = new Set<string>()
  const patterns = segments.map((segment) => {
    if (!segment.startsWith(':')) return escapeRegExp(segment)
    const name = segment.slice(1)
    if (!PARAMETER_NAME.test(name) || parameterNames.has(name)) {
      throw ruleError(ruleIndex, 'has an invalid or duplicate path parameter')
    }
    parameterNames.add(name)
    return SAFE_PATH_PARAMETER
  })
  return { patterns, parameterNames }
}

function assertSafeHttpUrl(sample: string, ruleIndex: number): void {
  let parsed: URL
  try {
    parsed = new URL(sample)
  } catch {
    throw ruleError(ruleIndex, 'destination must be an absolute HTTP(S) URL')
  }
  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  ) {
    throw ruleError(ruleIndex, 'destination must be a safe HTTP(S) URL')
  }
}

function validateDestination(
  destination: string,
  parameterNames: Set<string>,
  ruleIndex: number,
): boolean {
  if (!destination) throw ruleError(ruleIndex, 'destination must be a URL')

  const targetParameters = [...destination.matchAll(PARAMETER_PATTERN)].map(
    (match) => match[1],
  )
  for (const name of targetParameters) {
    if (!name || !parameterNames.has(name)) {
      throw ruleError(ruleIndex, `destination uses unknown parameter :${name}`)
    }
  }

  assertSafeHttpUrl(destination.replace(PARAMETER_PATTERN, 'sample'), ruleIndex)
  return targetParameters.includes('suffix')
}

export function parseSpecialRedirectRules(
  value: unknown,
): SpecialRedirectRule[] {
  const entries = parseRuleEntries(value)
  const seenPaths = new Set<string>()
  return entries.map((entry: unknown, ruleIndex): SpecialRedirectRule => {
    const [sourcePath, destination] = assertPair(entry, ruleIndex)
    assertSourcePath(sourcePath, ruleIndex)

    const normalizedPath =
      sourcePath === '/' ? '/' : sourcePath.replace(/\/$/, '')
    if (seenPaths.has(normalizedPath)) {
      throw ruleError(ruleIndex, `duplicates path ${normalizedPath}`)
    }
    seenPaths.add(normalizedPath)

    const segments = pathSegments(normalizedPath, ruleIndex)
    const { patterns, parameterNames } = compileSourcePattern(
      segments,
      ruleIndex,
    )
    const targetUsesSuffix = validateDestination(
      destination,
      parameterNames,
      ruleIndex,
    )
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
