import net from 'net';

export const DEFAULT_TRUSTED_FILE_HOSTS = ['res.cloudinary.com'];

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getTrustedFileHosts(): string[] {
  const raw = process.env.TRUSTED_FILE_HOSTS;
  if (!raw || raw.trim() === '') {
    return [...DEFAULT_TRUSTED_FILE_HOSTS];
  }
  const parsed = raw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 0 && h !== '*');
  return parsed.length > 0 ? parsed : [...DEFAULT_TRUSTED_FILE_HOSTS];
}

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!lower) {
    return true;
  }
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIP(lower) !== 0) {
    return true;
  }
  // Reject integer/hex IP representations (e.g., 2130706433 or 0x7f000001)
  if (/^\d+$/.test(lower) || /^0x[0-9a-f]+$/i.test(lower)) {
    return true;
  }
  return false;
}

export function validateTrustedRemoteUrl(raw: string, allowedHosts?: string[]): URL {
  const parsed = new URL(raw.trim());

  if (parsed.protocol !== 'https:') {
    throw new Error(`Untrusted URL protocol: ${parsed.protocol}`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('URL must not contain embedded credentials');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (isDisallowedHostname(hostname)) {
    throw new Error(`Untrusted hostname: ${parsed.hostname}`);
  }

  const hosts = (allowedHosts ?? getTrustedFileHosts())
    .map((h) => h.trim().toLowerCase().replace(/\.$/, ''))
    .filter((h) => h.length > 0 && h !== '*');

  const isAllowed = hosts.some((h) => hostname === h || hostname.endsWith(`.${h}`));
  if (!isAllowed) {
    throw new Error(`Untrusted remote host: ${parsed.hostname}`);
  }

  return parsed;
}
