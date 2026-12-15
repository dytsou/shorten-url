export function linksPageHref(homePath = '/'): string {
  const base = String(homePath || '/').replace(/\/+$/, '')
  return `${base}/links`
}

export function flagshipPageHref(homePath = '/'): string {
  const base = String(homePath || '/').replace(/\/+$/, '')
  return `${base}/flagship`
}
