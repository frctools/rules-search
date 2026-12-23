import type { H3Event } from "h3";

interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

const windows = new Map<string, { start: number; count: number }>();

export async function underRateLimit(
  event: H3Event,
  {
    binding,
    limit,
    windowMs,
  }: { binding: string; limit: number; windowMs: number },
): Promise<boolean> {
  const key = getRequestIP(event, { xForwardedFor: true }) ?? "unknown";
  const limiter = (
    event.context.cloudflare?.env as Record<string, unknown> | undefined
  )?.[binding] as RateLimitBinding | undefined;
  if (limiter?.limit) return (await limiter.limit({ key })).success;

  const now = Date.now();
  const window = windows.get(key);
  if (!window || now - window.start > windowMs) {
    if (windows.size > 10_000) windows.clear();
    windows.set(key, { start: now, count: 1 });
    return true;
  }
  return ++window.count <= limit;
}

export function isSameOrigin(event: H3Event): boolean {
  const site = getHeader(event, "sec-fetch-site");
  if (site) return site == "same-origin" || site == "none";
  const origin = getHeader(event, "origin");
  if (!origin) return true;
  try {
    return (
      new URL(origin).host == getRequestHost(event, { xForwardedHost: true })
    );
  } catch {
    return false;
  }
}
