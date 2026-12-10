/** Only allow in-app destinations so a `next` query parameter cannot redirect off-site. */
export function safeNextPath(value: string | null, fallback = '/dashboard'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return value;
}
