# Production baseline

Local Windows runs with the existing lockfile. Use npm run build and node --test *.test.js server/tests/*.test.js from the repository root.

| Checkpoint | Build seconds | Entry kB | Entry gzip kB | Tests passed |
| --- | ---: | ---: | ---: | ---: |
| Before changes | 5.39 | 377.94 | 118.98 | 181 |
| Foundation | 2.04 | 378.28 | 119.11 | 182 |
| Home | 4.85 | 378.96 | 119.36 | 182 |
| Integrated browser test build | 4.52 | 379.72 | 119.61 | 182 |

These are single build observations. Build time varies with caches. The entry increased by 0.63 kB compressed at the integrated checkpoint. Entry size excludes asynchronous chunks. A large-chunk warning already existed.

Headless Chrome mobile emulation checked document width across seven routes at four widths. This does not establish sustained frame rate, battery use, memory consumption, input latency or native camera throughput. Measure those on actual devices before setting performance claims.
