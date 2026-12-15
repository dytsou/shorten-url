export const SHORTENING_FLAG_KEY: string = 'shorten-routing'
export const KEY_PATTERN: RegExp = /^[A-Za-z0-9_-]{1,64}$/
export const MAX_DEFINITION_BYTES: number = 100 * 1024
export const DEFINITION_FIELDS: ReadonlySet<string> = new Set([
  'key',
  'description',
  'enabled',
  'defaultVariant',
  'default_variation',
  'variants',
  'rules',
])
export const VARIANT_FIELDS: ReadonlySet<string> = new Set([
  'key',
  'value',
  'url',
])
export const RULE_FIELDS: ReadonlySet<string> = new Set([
  'priority',
  'conditions',
  'countries',
  'country',
  'variant',
  'serve_variation',
  'rolloutPercentage',
])
export type ContextAttribute =
  | 'country'
  | 'regionCode'
  | 'continent'
  | 'timezone'
  | 'language'
  | 'utmSource'
  | 'utmMedium'
  | 'utmCampaign'
export const FLAGSHIP_CONTEXT_ATTRIBUTES: readonly ContextAttribute[] =
  Object.freeze<ContextAttribute[]>([
    'country',
    'regionCode',
    'continent',
    'timezone',
    'language',
    'utmSource',
    'utmMedium',
    'utmCampaign',
  ])
export const CONTEXT_ATTRIBUTES: ReadonlySet<unknown> = new Set<string>(
  FLAGSHIP_CONTEXT_ATTRIBUTES,
)
export const STRING_OPERATORS: ReadonlySet<unknown> = new Set([
  'equals',
  'not_equals',
  'contains',
  'starts_with',
  'ends_with',
  'in',
  'not_in',
])
export const ARRAY_OPERATORS: ReadonlySet<unknown> = new Set(['in', 'not_in'])
export const MAX_CONDITIONS_PER_RULE: number = 16
export const MAX_CONDITION_VALUES: number = 50
export const MAX_CONDITION_VALUE_LENGTH: number = 256
