import test from "node:test";
import assert from "node:assert/strict";

import { analyze, failed, parseCacheControl, parseSeconds, remainingTtl, summarize } from "../src/probe.ts";
import { formatJson, formatTable } from "../src/report.ts";
import { parseUrlList } from "../src/cli.ts";

test("parseCacheControl splits bare and quoted directives", () => {
  const cc = parseCacheControl('public, max-age=600, no-cache="Set-Cookie"');
  assert.equal(cc.get("max-age"), "600");
  assert.equal(cc.get("no-cache"), "Set-Cookie");
  assert.equal(cc.has("public"), true);
  assert.equal(cc.get("public"), null);
});

test("parseCacheControl ignores empty segments", () => {
  const cc = parseCacheControl(" , max-age=60 , ");
  assert.equal(cc.size, 1);
  assert.equal(cc.get("max-age"), "60");
});

test("parseSeconds rejects non numeric input", () => {
  assert.equal(parseSeconds("120"), 120);
  assert.equal(parseSeconds("12.5"), null);
  assert.equal(parseSeconds("-1"), null);
  assert.equal(parseSeconds(null), null);
});

test("analyze reads max-age, age and validators", () => {
  const info = analyze("https://assets.test/app.js", 200, {
    "cache-control": "public, max-age=3600, stale-while-revalidate=60",
    age: "600",
    etag: 'W/"abc"',
    "last-modified": "Wed, 21 Oct 2025 07:28:00 GMT",
  });
  assert.equal(info.maxAge, 3600);
  assert.equal(info.age, 600);
  assert.equal(info.freshness, 3600);
  assert.equal(info.staleWhileRevalidate, 60);
  assert.deepEqual(info.validators.map((validator) => validator.kind), ["etag", "last-modified"]);
  assert.equal(remainingTtl(info), 3000);
});

test("analyze prefers s-maxage for shared caches", () => {
  const info = analyze("https://assets.test/logo.svg", 200, {
    "cache-control": "max-age=60, s-maxage=900",
  });
  assert.equal(info.maxAge, 60);
  assert.equal(info.sMaxAge, 900);
  assert.equal(info.freshness, 900);
});

test("analyze collapses freshness when no-store is present", () => {
  const info = analyze("https://assets.test/secret", 200, {
    "cache-control": "no-store, max-age=600",
  });
  assert.equal(info.noStore, true);
  assert.equal(info.freshness, 0);
  assert.equal(remainingTtl(info), 0);
});

test("remainingTtl clamps stale entries to zero", () => {
  const info = analyze("https://assets.test/old.js", 200, {
    "cache-control": "max-age=60",
    age: "120",
  });
  assert.equal(remainingTtl(info), 0);
});

test("summarize counts cacheable, stale and failed probes", () => {
  const infos = [
    analyze("https://assets.test/a", 200, { "cache-control": "max-age=600" }),
    analyze("https://assets.test/b", 200, { "cache-control": "max-age=10", age: "99" }),
    failed("https://assets.test/c", "timeout"),
  ];
  assert.deepEqual(summarize(infos), { probed: 3, cacheable: 1, stale: 1, failed: 1 });
});

test("formatTable renders a header and a totals line", () => {
  const text = formatTable([analyze("https://assets.test/a", 200, { "cache-control": "max-age=600" })]);
  assert.match(text, /URL\s+STATUS/);
  assert.match(text, /probed=1 cacheable=1 stale=0 failed=0/);
});

test("formatJson round-trips through JSON.parse", () => {
  const payload = JSON.parse(formatJson([failed("https://assets.test/x", "dns")]));
  assert.equal(payload.summary.failed, 1);
  assert.equal(payload.results[0].error, "dns");
});

test("parseUrlList skips blanks and comments", () => {
  const urls = parseUrlList("# probe targets\n\nhttps://assets.test/a\nhttps://assets.test/b\n");
  assert.deepEqual(urls, ["https://assets.test/a", "https://assets.test/b"]);
});
