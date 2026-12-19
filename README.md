# cacheprobe

Reads a list of URLs, sends one request per line, and prints what the cache
headers actually promise. Built for spot-checking a CDN rollout without
opening devtools forty times.

## Quick start

```sh
node --experimental-strip-types src/cli.ts urls.txt --method HEAD
```

`urls.txt` holds one absolute URL per line; blank lines and `#` comments are
skipped.

```
https://assets.test/app.js
https://assets.test/logo.svg
```

Sample output:

```
URL                                         STATUS  MAX-AGE  TTL        VALIDATORS
https://assets.test/app.js                  200     31536000 31499900s  etag
https://assets.test/logo.svg                200     600      480s       etag+last-modified

probed=2 cacheable=2 stale=0 failed=0
```

## Flags

| Flag | Default | Meaning |
| --- | --- | --- |
| `--method <verb>` | `HEAD` | Request method. Use `GET` for origins that reject HEAD. |
| `--timeout <ms>` | `5000` | Per-request budget before the probe is aborted. |
| `--header <k: v>` | none | Extra request header. Repeatable. |
| `--json` | off | Emit the raw report instead of the table. |
| `-h`, `--help` | | Print usage and stop. |

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Every URL answered and parsed. |
| `1` | At least one probe failed: DNS, TLS, timeout. |
| `2` | Bad invocation: missing file, unknown flag, empty list. |

## What gets reported

`max-age` and `s-maxage` are read as seconds, then `age` is subtracted to get
the remaining TTL. `no-store` and `no-cache` collapse the freshness lifetime to
zero. Validators show up as `etag`, `last-modified`, or both.

## JSON output

`--json` swaps the table for `{ summary, results }`. Each result carries the raw
`maxAge`, `sMaxAge`, `age`, `freshness`, the validator list, and an `error`
field that stays null on success, so two runs can be diffed without scraping
the table.

## Tests

```sh
node --experimental-strip-types --test test/
```

Source and issues: https://github.com/2170o/cacheprobe
