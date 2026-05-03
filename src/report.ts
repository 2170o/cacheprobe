import type { CacheInfo } from "./probe.ts";
import { remainingTtl, summarize } from "./probe.ts";

function pad(value: string, width: number): string {
  return value.length >= width ? value : value + " ".repeat(width - value.length);
}

function ttlLabel(info: CacheInfo): string {
  const ttl = remainingTtl(info);
  return ttl === null ? "-" : `${ttl}s`;
}

function validatorLabel(info: CacheInfo): string {
  if (info.validators.length === 0) return "-";
  return info.validators.map((validator) => validator.kind).join("+");
}

export function formatTable(infos: CacheInfo[]): string {
  const rows: string[] = [];
  rows.push(pad("URL", 44) + pad("STATUS", 8) + pad("MAX-AGE", 9) + pad("TTL", 8) + "VALIDATORS");
  for (const info of infos) {
    const status = info.error === null ? String(info.status) : "ERR";
    const maxAge = info.maxAge === null ? "-" : `${info.maxAge}s`;
    rows.push(pad(info.url, 44) + pad(status, 8) + pad(maxAge, 9) + pad(ttlLabel(info), 8) + validatorLabel(info));
  }
  const totals = summarize(infos);
  rows.push("");
  rows.push(`probed=${totals.probed} cacheable=${totals.cacheable} stale=${totals.stale} failed=${totals.failed}`);
  return rows.join("\n");
}

export function formatJson(infos: CacheInfo[]): string {
  return JSON.stringify({ summary: summarize(infos), results: infos }, null, 2);
}
