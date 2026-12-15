import type { Endpoints, WorkerSettings } from './types.ts'
import { wantsJson } from './validate.ts'

function withHostedPageBase(html: string, url: string): string {
  if (!/<head\b/i.test(html) || /<base\b/i.test(html)) return html
  let baseUrl: string
  try {
    baseUrl = new URL('.', url).href
  } catch {
    return html
  }
  const escapedBaseUrl = baseUrl
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
  return html.replace(
    /<head\b[^>]*>/i,
    (head) => `${head}<base href="${escapedBaseUrl}">`,
  )
}

async function fetchHostedPage(
  url: string | null,
  status = 200,
): Promise<Response> {
  if (!url) {
    return new Response('Page is not configured', {
      status,
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
    })
  }
  const upstream = await fetch(url, { redirect: 'follow' })
  const html = withHostedPageBase(await upstream.text(), url)
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html;charset=UTF-8' },
  })
}

async function fetchInterstitial(
  url: string | null,
  destination: string,
): Promise<Response> {
  if (!url) {
    return new Response('Redirect interstitial is not configured', {
      status: 503,
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
    })
  }
  const upstream = await fetch(url)
  const html = (await upstream.text()).replace(/{Replace}/gm, destination)
  return new Response(html, {
    headers: { 'content-type': 'text/html;charset=UTF-8' },
  })
}

export type ResponseEndpoints = Pick<
  Endpoints,
  'frontendOrigin' | 'shortenPage' | 'errorPage' | 'notFoundPage'
>

export function createResponses({
  worker,
  endpoints,
}: {
  worker: Pick<WorkerSettings, 'cors'>
  endpoints: Partial<ResponseEndpoints>
}): Responses {
  function corsHeaders(): Record<string, string> {
    if (worker.cors !== 'on') return {}
    let allowedOrigin = endpoints.frontendOrigin || ''
    if (!allowedOrigin && endpoints.shortenPage) {
      try {
        allowedOrigin = new URL(endpoints.shortenPage).origin
      } catch {
        allowedOrigin = ''
      }
    }
    allowedOrigin ||= '*'
    return {
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Methods': 'POST, GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    }
  }

  function htmlHeaders(): Record<string, string> {
    return { 'content-type': 'text/html;charset=UTF-8', ...corsHeaders() }
  }

  function jsonHeaders(): Record<string, string> {
    return {
      'content-type': 'application/json;charset=UTF-8',
      ...corsHeaders(),
    }
  }

  function jsonResponse(payload: unknown, status: number): Response {
    return new Response(JSON.stringify(payload), {
      status,
      headers: jsonHeaders(),
    })
  }

  async function errorResponse(
    message: string,
    code: number,
    request: Request,
  ): Promise<Response> {
    if (wantsJson(request) || !endpoints.errorPage) {
      return jsonResponse({ status: code, message }, code)
    }
    const url = `${endpoints.errorPage}?message=${encodeURIComponent(message)}&code=${encodeURIComponent(code)}`
    return fetchHostedPage(url, code)
  }

  function notFound(): Promise<Response> | Response {
    if (!endpoints.notFoundPage) {
      return jsonResponse({ status: 404, message: 'URL not found' }, 404)
    }
    return fetchHostedPage(endpoints.notFoundPage, 404)
  }

  return {
    corsHeaders,
    htmlHeaders,
    jsonHeaders,
    jsonResponse,
    fetchHostedPage,
    fetchInterstitial,
    errorResponse,
    notFound,
  }
}

export interface Responses {
  corsHeaders(): Record<string, string>
  htmlHeaders(): Record<string, string>
  jsonHeaders(): Record<string, string>
  jsonResponse(payload: unknown, status: number): Response
  fetchHostedPage(url: string | null, status?: number): Promise<Response>
  fetchInterstitial(url: string | null, destination: string): Promise<Response>
  errorResponse(
    message: string,
    code: number,
    request: Request,
  ): Promise<Response>
  notFound(): Promise<Response> | Response
}
