/** CORS allowlist matching, with `*` wildcards for preview deployments. */

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Turns "https://a.com, https://*.vercel.app" into exact-match patterns. */
export function parseAllowedOrigins(value: string): RegExp[] {
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0)
    .map((origin) => {
      // `*` stands for exactly one subdomain label, so "*.vercel.app" can't match "evil.com/.vercel.app".
      const pattern = origin.split('*').map(escapeRegExp).join('[a-z0-9-]+');
      return new RegExp(`^${pattern}$`, 'i');
    });
}

export function isOriginAllowed(origin: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(origin));
}
