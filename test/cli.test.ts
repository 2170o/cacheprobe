import test from "node:test";
import assert from "node:assert/strict";

import { parseArgs, parseUrlList } from "../src/cli.ts";

test("parseArgs defaults to HEAD with a five second budget", () => {
  const opts = parseArgs(["urls.txt"]);
  assert.equal(opts.file, "urls.txt");
  assert.equal(opts.method, "HEAD");
  assert.equal(opts.timeout, 5000);
  assert.equal(opts.json, false);
  assert.deepEqual(opts.headers, []);
});

test("parseArgs collects repeated header flags", () => {
  const opts = parseArgs(["urls.txt", "--header", "accept: */*", "--header", "pragma: no-cache"]);
  assert.deepEqual(opts.headers, ["accept: */*", "pragma: no-cache"]);
});

test("parseArgs upper-cases the method and keeps json", () => {
  const opts = parseArgs(["urls.txt", "--method", "get", "--json", "--timeout", "250"]);
  assert.equal(opts.method, "GET");
  assert.equal(opts.json, true);
  assert.equal(opts.timeout, 250);
});

test("parseUrlList keeps order and drops comments", () => {
  const urls = parseUrlList("\n# note\nhttps://assets.test/a\nhttps://assets.test/b\n");
  assert.deepEqual(urls, ["https://assets.test/a", "https://assets.test/b"]);
});
