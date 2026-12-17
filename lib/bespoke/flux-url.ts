/**
 * Strict SSRF-safe validator for dynamic user-supplied 2D FLUX GPU tunnel URLs.
 * Only permits HTTPS endpoints on known GPU/tunnel hosts (trycloudflare, ngrok, modal, runpod, e2enetworks).
 */

const ALLOWED_HOST_SUFFIXES = [
  '.trycloudflare.com',
  '.ngrok-free.app',
  '.ngrok.io',
  '.modal.run',
  '.runpod.net',
  '.e2enetworks.net',
];

export function validateFluxTunnelUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase();
  const isAllowed = ALLOWED_HOST_SUFFIXES.some(suffix => host.endsWith(suffix) && host.length > suffix.length + 2);
  if (!isAllowed) return null;

  return `${parsed.protocol}//${parsed.host}`;
}
