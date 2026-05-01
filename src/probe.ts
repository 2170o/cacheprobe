export type Validator = {
  kind: "etag" | "last-modified";
  value: string;
};

export type CacheInfo = {
  url: string;
  status: number | null;
  maxAge: number | null;
  sMaxAge: number | null;
  age: number;
  freshness: number | null;
  noStore: boolean;
  noCache: boolean;
  mustRevalidate: boolean;
  staleWhileRevalidate: number | null;
  validators: Validator[];
  error: string | null;
};

export type Totals = {
  probed: number;
  cacheable: number;
  stale: number;
  failed: number;
};

const QUOTED = /^"(.*)"$/;

export function parseCacheControl(header: string): Map<string, string | null> {
  const directives = new Map<string, string | null>();
  for (const raw of header.split(",")) {
    const part = raw.trim();
    if (part.length === 0) continue;
    const eq = part.indexOf("=");
    if (eq === -1) {
      directives.set(part.toLowerCase(), null);
      continue;
    }
    const key = part.slice(0, eq).trim().toLowerCase();
    let value = part.slice(eq + 1).trim();
    const quoted = QUOTED.exec(value);
    if (quoted !== null) value = quoted[1];
    directives.set(key, value);
  }
  return directives;
}

export function parseSeconds(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const seconds = Number(trimmed);
  return Number.isSafeInteger(seconds) ? seconds : null;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | null {
  const raw = headers[name];
  if (raw === undefined) return null;
  if (Array.isArray(raw)) return raw.length > 0 ? raw[0] : null;
  return raw;
}

export function analyze(
  url: string,
  status: number,
  headers: Record<string, string | string[] | undefined>,
): CacheInfo {
  const directives = parseCacheControl(headerValue(headers, "cache-control") ?? "");
  const age = parseSeconds(headerValue(headers, "age")) ?? 0;
  const maxAge = parseSeconds(directives.get("max-age"));
  const sMaxAge = parseSeconds(directives.get("s-maxage"));
  const staleWhileRevalidate = parseSeconds(directives.get("stale-while-revalidate"));
  const validators: Validator[] = [];
  const etag = headerValue(headers, "etag");
  if (etag !== null && etag.length > 0) {
    validators.push({ kind: "etag", value: etag });
  }
  const lastModified = headerValue(headers, "last-modified");
  if (lastModified !== null && lastModified.length > 0) {
    validators.push({ kind: "last-modified", value: lastModified });
  }
  const blocked = directives.has("no-store") || directives.has("no-cache");
  return {
    url,
    status,
    maxAge,
    sMaxAge,
    age,
    freshness: blocked ? 0 : sMaxAge ?? maxAge,
    noStore: directives.has("no-store"),
    noCache: directives.has("no-cache"),
    mustRevalidate: directives.has("must-revalidate"),
    staleWhileRevalidate,
    validators,
    error: null,
  };
}

export function failed(url: string, error: string): CacheInfo {
  return {
    url,
    status: null,
    maxAge: null,
    sMaxAge: null,
    age: 0,
    freshness: null,
    noStore: false,
    noCache: false,
    mustRevalidate: false,
    staleWhileRevalidate: null,
    validators: [],
    error,
  };
}

export function remainingTtl(info: CacheInfo): number | null {
  if (info.freshness === null) return null;
  const left = info.freshness - info.age;
  return left > 0 ? left : 0;
}

export function summarize(infos: CacheInfo[]): Totals {
  let cacheable = 0;
  let stale = 0;
  let failedCount = 0;
  for (const info of infos) {
    if (info.error !== null) {
      failedCount += 1;
      continue;
    }
    const ttl = remainingTtl(info);
    if (ttl !== null && ttl > 0) cacheable += 1;
    else stale += 1;
  }
  return { probed: infos.length, cacheable, stale, failed: failedCount };
}
