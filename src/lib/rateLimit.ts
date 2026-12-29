import dbConnect from '@/lib/dbConnect';
import RateLimit from '@/model/RateLimit';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const FALLBACK_STORE = new Map<string, { count: number; resetAt: number }>();

function pruneFallbackStore(now: number) {
  if (FALLBACK_STORE.size < 250) return;
  for (const [k, v] of FALLBACK_STORE.entries()) {
    if (now > v.resetAt) {
      FALLBACK_STORE.delete(k);
    }
  }
}

export function checkFallbackRateLimitWithMeta(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  pruneFallbackStore(now);
  const entry = FALLBACK_STORE.get(key);
  if (!entry || now > entry.resetAt) {
    FALLBACK_STORE.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
    };
  }
  if (entry.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.count),
    retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

async function checkUpstashRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult | null> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!restUrl || !restToken) return null;

  try {
    const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
    const namespacedKey = `tc:rl:${key}`;
    const res = await fetch(`${restUrl.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', namespacedKey],
        ['EXPIRE', namespacedKey, windowSeconds, 'NX'],
        ['TTL', namespacedKey],
      ]),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data?.[0]?.result ?? 1);
    const ttl = Number(data?.[2]?.result ?? windowSeconds);
    const retryAfterSeconds = ttl > 0 ? ttl : windowSeconds;
    return {
      allowed: count <= maxRequests,
      remaining: Math.max(0, maxRequests - count),
      retryAfterSeconds,
    };
  } catch {
    return null;
  }
}

/**
 * Multi-instance shared rate limiter:
 * 1) Optional Upstash Redis when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set.
 * 2) Default M0-safe MongoDB TTL-indexed RateLimit bucket store.
 * 3) Bounded process-local fallback if database is unavailable.
 */
export async function checkSharedRateLimitWithMeta(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): Promise<RateLimitResult> {
  const upstashResult = await checkUpstashRateLimit(key, maxRequests, windowMs);
  if (upstashResult) return upstashResult;

  try {
    await dbConnect();
    const now = new Date();
    const windowExpiresAt = new Date(now.getTime() + windowMs);

    // Atomically reset expired bucket or increment active bucket
    const existing = (await RateLimit.findOne({ key }).lean()) as {
      count?: number;
      expiresAt?: Date;
    } | null;

    if (!existing || !existing.expiresAt || new Date(existing.expiresAt) <= now) {
      try {
        const updated = (await RateLimit.findOneAndUpdate(
          {
            key,
            $or: [
              { expiresAt: { $lte: now } },
              { expiresAt: { $exists: false } },
            ],
          },
          { $set: { count: 1, expiresAt: windowExpiresAt } },
          { upsert: true, new: true }
        ).lean()) as { count?: number } | null;

        const count = Number(updated?.count ?? 1);
        return {
          allowed: count <= maxRequests,
          remaining: Math.max(0, maxRequests - count),
          retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
        };
      } catch {
        // Handle concurrent rollover race cleanly by incrementing active key
        const retried = (await RateLimit.findOneAndUpdate(
          { key },
          { $inc: { count: 1 } },
          { new: true }
        ).lean()) as { count?: number } | null;
        const count = Number(retried?.count ?? 1);
        return {
          allowed: count <= maxRequests,
          remaining: Math.max(0, maxRequests - count),
          retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
        };
      }
    }

    const updated = (await RateLimit.findOneAndUpdate(
      { key, expiresAt: { $gt: now } },
      { $inc: { count: 1 } },
      { new: true }
    ).lean()) as { count?: number; expiresAt?: Date } | null;

    if (!updated) {
      return checkFallbackRateLimitWithMeta(key, maxRequests, windowMs);
    }

    const count = Number(updated.count ?? 1);
    const retryAfterSeconds = updated.expiresAt
      ? Math.max(1, Math.ceil((new Date(updated.expiresAt).getTime() - now.getTime()) / 1000))
      : Math.max(1, Math.ceil(windowMs / 1000));

    return {
      allowed: count <= maxRequests,
      remaining: Math.max(0, maxRequests - count),
      retryAfterSeconds,
    };
  } catch {
    return checkFallbackRateLimitWithMeta(key, maxRequests, windowMs);
  }
}

export async function checkSharedRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): Promise<boolean> {
  const res = await checkSharedRateLimitWithMeta(key, maxRequests, windowMs);
  return res.allowed;
}

export function getRequestClientIp(req: { headers?: Headers | Record<string, string | string[] | undefined> }): string {
  const headers = req?.headers;
  if (!headers) return 'unknown';

  const getHeader = (name: string): string => {
    if (typeof (headers as Headers).get === 'function') {
      return (headers as Headers).get(name) || '';
    }
    const record = headers as Record<string, string | string[] | undefined>;
    const raw = record[name] ?? record[name.toLowerCase()];
    return Array.isArray(raw) ? raw[0] || '' : raw || '';
  };

  const vercelForwarded = getHeader('x-vercel-forwarded-for');
  if (vercelForwarded) {
    return vercelForwarded.split(',')[0].trim() || 'unknown';
  }

  const cfConnectingIp = getHeader('cf-connecting-ip').trim();
  if (cfConnectingIp) {
    return cfConnectingIp;
  }

  const forwarded = getHeader('x-forwarded-for');
  return forwarded.split(',')[0].trim() || getHeader('x-real-ip').trim() || 'unknown';
}
