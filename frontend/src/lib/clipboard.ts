export async function copyText(value: string): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    throw new Error('Copy is not available')
  }
  await navigator.clipboard.writeText(value)
}
