import { authorizeRequest } from '../../../middleware/auth.ts'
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
import { readDraft } from '../domain/draft.ts'
import { DELETE_GRANT, READ_GRANT, WRITE_GRANT } from './constants.ts'
import { type PageContext, renderPage } from './render.ts'

export function redirect(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location } })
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
  const auth = await authorizeRequest(request, env, READ_GRANT)
  if (!auth.ok) return new Response(auth.message, { status: auth.status })
  const draft = readDraft(form)
  if (String(form.get('add')) === 'rule')
    draft.rules.push({ cidr: '', url: '', enabled: true })
  else draft.variants.push({ url: '', weight: '', enabled: true })
  return renderPage(ctx, {
    draft,
    editing: String(form.get('intent') ?? 'create') === 'update',
  })
}

export async function saveLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const { kv, worker, page } = ctx
  const draft = readDraft(form)
  const editing = String(form.get('intent') ?? 'create') === 'update'

  const auth = await authorizeRequest(request, env, WRITE_GRANT)
  if (!auth.ok) return new Response(auth.message, { status: auth.status })

  const key = editing ? draft.key : draft.key || randomString(worker)
  const fail = (error: string, status = 400) =>
    renderPage(ctx, { draft: { ...draft, key }, editing, error }, status)
  if (!isValidCustomSlug(key, worker)) {
    return fail('Keys use 1 to 50 letters, numbers, hyphens, or underscores.')
  }
  const existing = await kv.get(key)
  if (editing && existing === null)
    return fail('That link no longer exists.', 404)
  if (!editing && existing !== null)
    return fail('That key already exists.', 409)

  const enabled = existing === null ? true : parseLinkValue(existing).enabled

  let value: string
  if (draft.mode === 'single') {
    const url = draft.variants[0]?.url ?? ''
    if (!url) return fail('Add a destination URL.')
    if (!isValidUrl(url)) return fail(`Invalid destination URL: ${url}`)
    value = encodeLinkValue(singleLink(url, enabled))
  } else if (draft.mode === 'ab') {
    const checked = validateSplit(draft.variants, draft.fallback)
    if (!checked.ok) return fail(checked.errors.join(' '))
    value = encodeSplitValue(checked.variants, enabled, checked.fallback)
  } else {
    const checked = validateIpRules(draft.rules, draft.fallback)
    if (!checked.ok) return fail(checked.errors.join(' '))
    value = encodeRulesValue(checked.rules, checked.fallback, enabled)
  }

  if (existing !== null) await releaseReverseIndex(kv, existing, key)
  await kv.put(key, value)
  return redirect(`${page}?notice=${encodeURIComponent(`Saved /${key}.`)}`)
}

export async function deleteLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const { kv, page } = ctx
  const auth = await authorizeRequest(request, env, DELETE_GRANT)
  if (!auth.ok) return new Response(auth.message, { status: auth.status })
  const key = String(form.get('key') ?? '')
  const existing = await kv.get(key)
  if (existing === null) {
    return redirect(
      `${page}?error=${encodeURIComponent('That link no longer exists.')}`,
    )
  }
  await releaseReverseIndex(kv, existing, key)
  await kv.delete(key)
  return redirect(`${page}?notice=${encodeURIComponent(`Deleted /${key}.`)}`)
}

export async function toggleLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const { kv, page } = ctx
  const auth = await authorizeRequest(request, env, WRITE_GRANT)
  if (!auth.ok) return new Response(auth.message, { status: auth.status })
  const key = String(form.get('key') ?? '')
  const existing = await kv.get(key)
  if (existing === null) {
    return redirect(
      `${page}?error=${encodeURIComponent('That link no longer exists.')}`,
    )
  }
  const current = parseLinkValue(existing)
  const next = { ...current, enabled: !current.enabled } as ParsedLink
  if (!next.enabled) await releaseReverseIndex(kv, existing, key)
  await kv.put(key, encodeLinkValue(next))
  return redirect(
    `${page}?notice=${encodeURIComponent(`${next.enabled ? 'Enabled' : 'Disabled'} /${key}.`)}`,
  )
}
