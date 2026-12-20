// The text to show for a failed request, whatever it failed with.
export function messageOf(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'The request could not be completed.'
}
