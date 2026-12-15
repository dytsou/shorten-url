import { sha512 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { customRandom } from 'nanoid'
import type { WorkerSettings } from './types.ts'

export type RandomKeySettings = Pick<
  WorkerSettings,
  'random_chars' | 'min_random_key_length'
>

const randomBytes = (size: number): Uint8Array =>
  crypto.getRandomValues(new Uint8Array(size))

export function randomString(
  worker: RandomKeySettings,
  length: number = worker.min_random_key_length,
): string {
  return customRandom(worker.random_chars, length, randomBytes)()
}

export function sha512Hex(text: string): string {
  return bytesToHex(sha512(new TextEncoder().encode(text)))
}
