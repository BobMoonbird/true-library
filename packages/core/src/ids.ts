/** IDs for rows the user creates (shelves, stacks, ...): random, prefixed for readability in logs and exports. */
export function newId(prefix: 'shelf' | 'room' | 'sep' | 'stack' | 'si' | 'plan' | 'dev'): string {
  return `${prefix}_${crypto.randomUUID().replaceAll('-', '')}`
}

/**
 * Records imported from a service get a deterministic id from the source URI, so two devices that
 * import the same album before they first sync produce the same row instead of a duplicate
 * (ADR-002). Example: `spotify:album:4aawyAB9vmqN3uQ7FjRGTy`.
 */
export function recordIdFromUri(uri: string): string {
  if (!/^[a-z]+:(album|playlist):[A-Za-z0-9]+$/.test(uri))
    throw new Error(`Not an album or playlist URI: ${uri}`)
  return uri
}
