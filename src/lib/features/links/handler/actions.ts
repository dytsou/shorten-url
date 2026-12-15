import { authorizeRequest, type Grant } from '../../../middleware/auth.ts'
import { randomString, sha512Hex } from '../../../shared/crypto.ts'
import {
  encodeLinkValue,
  encodeRulesValue,
  encodeSplitValue,
  type ParsedLink,
  parseLinkValue,
  singleLink,
  validateIpRules,
  validateSplit,
} from '../../../shared/link/index.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { isValidCustomSlug, isValidUrl } from '../../../shared/validate.ts'
import { type Draft, readDraft } from '../domain/draft.ts'
import { DELETE_GRANT, READ_GRANT, WRITE_GRANT } from './constants.ts'
import { type PageContext, renderPage } from './render.ts'

const MISSING_LINK = 'That link no longer exists.'

type EncodeResult = { value: string } | { error: string }

export function redirect(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location } })
}

function queryRedirect(
  page: string,
  param: 'notice' | 'error',
  text: string,
): Response {
  return redirect(`${page}?${param}=${encodeURIComponent(text)}`)
}

async function denyUnlessAuthorized(
  request: Request,
  env: WorkerEnv,
  grant: Grant,
): Promise<Response | null> {
  const auth = await authorizeRequest(request, env, grant)
  return auth.ok ? null : new Response(auth.message, { status: auth.status })
}

function isUpdateIntent(form: FormData): boolean {
  return String(form.get('intent') ?? 'create') === 'update'
}

function formKey(form: FormData): string {
  return String(form.get('key') ?? '')
}

function encodeDraft(draft: Draft, enabled: boolean): EncodeResult {
  if (draft.mode === 'single') {
    const url = draft.variants[0]?.url ?? ''
    if (!url) return { error: 'Add a destination URL.' }
    if (!isValidUrl(url)) return { error: `Invalid destination URL: ${url}` }
    return { value: encodeLinkValue(singleLink(url, enabled)) }
  }
  if (draft.mode === 'ab') {
    const checked = validateSplit(draft.variants, draft.fallback)
    if (!checked.ok) return { error: checked.errors.join(' ') }
    return {
      value: encodeSplitValue(checked.variants, enabled, checked.fallback),
    }
  }
  const checked = validateIpRules(draft.rules, draft.fallback)
  if (!checked.ok) return { error: checked.errors.join(' ') }
  return { value: encodeRulesValue(checked.rules, checked.fallback, enabled) }
}

export async function releaseReverseIndex(
  kv: KVNamespace,
  value: string,
  key: string,
): Promise<void> {
  const link = parseLinkValue(value)
  if (link.type !== 'single') return
  const hash = sha512Hex(link.url)
  if ((await kv.get(hash)) === key) await kv.delete(hash)
}

export async function addRow(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const denied = await denyUnlessAuthorized(request, env, READ_GRANT)
  if (denied) return denied
  const draft = readDraft(form)
  if (String(form.get('add')) === 'rule')
    draft.rules.push({ cidr: '', url: '', enabled: true })
  else draft.variants.push({ url: '', weight: '', enabled: true })
  return renderPage(ctx, { draft, editing: isUpdateIntent(form) })
}

export async function saveLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const { kv, worker, page } = ctx
  const draft = readDraft(form)
  const editing = isUpdateIntent(form)

  const denied = await denyUnlessAuthorized(request, env, WRITE_GRANT)
  if (denied) return denied

  const key = editing ? draft.key : draft.key || randomString(worker)
  const fail = (error: string, status = 400) =>
    renderPage(ctx, { draft: { ...draft, key }, editing, error }, status)
  if (!isValidCustomSlug(key, worker)) {
    return fail('Keys use 1 to 50 letters, numbers, hyphens, or underscores.')
  }
  const existing = await kv.get(key)
  if (editing && existing === null) return fail(MISSING_LINK, 404)
  if (!editing && existing !== null) {
    return fail('That key already exists.', 409)
  }

  const enabled = existing === null ? true : parseLinkValue(existing).enabled
  const encoded = encodeDraft(draft, enabled)
  if ('error' in encoded) return fail(encoded.error)

  if (existing !== null) await releaseReverseIndex(kv, existing, key)
  await kv.put(key, encoded.value)
  return queryRedirect(page, 'notice', `Saved /${key}.`)
}

export async function deleteLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const { kv, page } = ctx
  const denied = await denyUnlessAuthorized(request, env, DELETE_GRANT)
  if (denied) return denied
  const key = formKey(form)
  const existing = await kv.get(key)
  if (existing === null) return queryRedirect(page, 'error', MISSING_LINK)
  await releaseReverseIndex(kv, existing, key)
  await kv.delete(key)
  return queryRedirect(page, 'notice', `Deleted /${key}.`)
}

export async function toggleLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const { kv, page } = ctx
  const denied = await denyUnlessAuthorized(request, env, WRITE_GRANT)
  if (denied) return denied
  const key = formKey(form)
  const existing = await kv.get(key)
  if (existing === null) return queryRedirect(page, 'error', MISSING_LINK)
  const current = parseLinkValue(existing)
  const next = { ...current, enabled: !current.enabled } as ParsedLink
  if (!next.enabled) await releaseReverseIndex(kv, existing, key)
  await kv.put(key, encodeLinkValue(next))
  const state = next.enabled ? 'Enabled' : 'Disabled'
  return queryRedirect(page, 'notice', `${state} /${key}.`)
}
