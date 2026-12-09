function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPassword(password: string, existingSalt?: string): Promise<string> {
  const saltBytes = existingSalt
    ? null
    : crypto.getRandomValues(new Uint8Array(16));
  const salt = existingSalt || bytesToHex(saltBytes!);
  const encoded = new TextEncoder().encode(`${salt}:${password}`);

  if (typeof crypto.subtle !== 'undefined') {
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return `${salt}:${bytesToHex(new Uint8Array(digest))}`;
  }

  // Deterministic fallback if SubtleCrypto is unavailable on insecure origins
  let hash = 2166136261;
  for (let i = 0; i < encoded.length; i++) {
    hash ^= encoded[i];
    hash = Math.imul(hash, 16777619);
  }
  return `${salt}:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export async function verifyPasswordHash(password: string, stored: string): Promise<boolean> {
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const computed = await hashPassword(password, salt);
  return computed === stored;
}
