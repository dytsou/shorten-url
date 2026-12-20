import { describe, expect, it } from 'vitest'
import { SLUG_PATTERN, URL_PATTERN } from '../src/lib/shared/constants.ts'
import { randomString } from '../src/lib/shared/crypto.ts'
import { isValidCustomSlug, isValidUrl } from '../src/lib/shared/validate.ts'

const workerConfig = {
  min_random_key_length: 6,
  max_custom_slug_length: 50,
  random_chars: 'ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678',
  reserved_slugs: [
    'api',
    'admin',
    'www',
    'mail',
    'ftp',
    'localhost',
    'password',
    'settings',
  ],
}

const allowedChars = new Set(workerConfig.random_chars)

describe('URL Validation', () => {
  it.each([
    'https://example.com',
    'http://example.com',
    'https://www.example.com/path',
    'https://example.com/path?query=value',
  ])('accepts valid URL %s', (url) => {
    expect(isValidUrl(url)).toBe(true)
    expect(URL_PATTERN.test(url)).toBe(true)
  })

  it.each([
    'not-a-url',
    'ftp://example.com',
    'example.com',
    '',
    'https://example.com/a b',
    'https://exa mple.com',
    ' https://example.com',
    'https://example.com\n',
  ])('rejects invalid URL %s', (url) => {
    expect(isValidUrl(url)).toBe(false)
  })
})

describe('Custom Slug Validation', () => {
  it.each(['my-link', 'my_link', 'myLink123', 'a', 'a'.repeat(50)])(
    'accepts valid slug %s',
    (slug) => {
      expect(isValidCustomSlug(slug, workerConfig)).toBe(true)
      expect(SLUG_PATTERN.test(slug)).toBe(true)
    },
  )

  it.each([
    'my link',
    'my@link',
    'my.link',
    '',
    'a'.repeat(51),
    'api',
    'ADMIN',
    'settings',
  ])('rejects invalid slug %s', (slug) => {
    expect(isValidCustomSlug(slug, workerConfig)).toBe(false)
  })
})

describe('Random String Generation', () => {
  it.each([6, 8, 10, 20])('generates strings of length %i', (len) => {
    const result = randomString(workerConfig, len)
    expect(result).toHaveLength(len)
    expect([...result].every((char) => allowedChars.has(char))).toBe(true)
  })

  it.each([
    'o',
    'O',
    'L',
    'l',
    '0',
    '1',
    '9',
    'g',
    'q',
    'V',
    'v',
    'U',
    'u',
    'I',
  ])('excludes confusing character %s', (char) => {
    expect(allowedChars.has(char)).toBe(false)
  })
})
