#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import process from "node:process";
import { pathToFileURL } from "node:url";

import type { CacheInfo } from "./probe.ts";
import { analyze, failed } from "./probe.ts";
import { formatJson, formatTable } from "./report.ts";

export type Options = {
  file: string;
  method: string;
  timeout: number;
  json: boolean;
  headers: string[];
};

const USAGE = `usage: cacheprobe <urls.txt> [options]

  --method <verb>    request method, default HEAD
  --timeout <ms>     per-request budget, default 5000
  --header <k: v>    extra request header, repeatable
  --json             emit the raw report instead of the table
  -h, --help         show this text`;

function usageError(message: string): never {
  process.stderr.write(`cacheprobe: ${message}\n\n${USAGE}\n`);
  process.exit(2);
}

export function parseArgs(argv: string[]): Options {
  const opts: Options = { file: "", method: "HEAD", timeout: 5000, json: false, headers: [] };
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      process.stdout.write(`${USAGE}\n`);
      process.exit(0);
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--method") {
      opts.method = (argv[++i] ?? "").toUpperCase();
    } else if (arg === "--timeout") {
      const raw = argv[++i] ?? "";
      const millis = Number(raw);
      if (!Number.isInteger(millis) || millis <= 0) usageError(`bad timeout: ${raw}`);
      opts.timeout = millis;
    } else if (arg === "--header") {
      opts.headers.push(argv[++i] ?? "");
    } else if (arg.startsWith("-")) {
      usageError(`unknown flag: ${arg}`);
    } else {
      rest.push(arg);
    }
  }
  if (rest.length !== 1) usageError("expected exactly one url file");
  opts.file = rest[0];
  return opts;
}

export function parseUrlList(text: string): string[] {
  const urls: string[] = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue;
    urls.push(trimmed);
  }
  return urls;
}

function headersToRecord(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

function requestHeaders(pairs: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of pairs) {
    const idx = raw.indexOf(":");
    if (idx > 0) out[raw.slice(0, idx).trim()] = raw.slice(idx + 1).trim();
  }
  return out;
}

export async function probeOne(url: string, opts: Options): Promise<CacheInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeout);
  try {
    const res = await fetch(url, {
      method: opts.method,
      headers: requestHeaders(opts.headers),
      redirect: "follow",
      signal: controller.signal,
    });
    return analyze(url, res.status, headersToRecord(res.headers));
  } catch (error) {
    return failed(url, error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
  }
}

export async function main(argv: string[]): Promise<number> {
  const opts = parseArgs(argv);
  let text: string;
  try {
    text = await readFile(opts.file, "utf8");
  } catch {
    usageError(`cannot read ${opts.file}`);
  }
  const urls = parseUrlList(text);
  if (urls.length === 0) usageError(`${opts.file} contains no urls`);
  const results: CacheInfo[] = [];
  for (const url of urls) {
    results.push(await probeOne(url, opts));
  }
  const body = opts.json ? formatJson(results) : formatTable(results);
  process.stdout.write(`${body}\n`);
  return results.some((info) => info.error !== null) ? 1 : 0;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
