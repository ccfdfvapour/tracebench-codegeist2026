# Dependency notice inventory

`runtime-index.json` records installed production dependencies from both lockfiles, copied publisher notices, file SHA-256 values, and coverage of the actual bundled dependencies. Some installed packages are eliminated by the build and are not shipped in the browser assets. SDK packages retained as external backend dependencies will be installed by Forge in the registered app; the SDK notices are also included here.

The original TraceBench code is MIT-licensed. Third-party code retains its own terms. In particular, Forge SDK files refer to the Atlassian Developer Terms; the project's MIT license does not replace those terms.

## iframe-resizer 4.4.5

This exact version declares `"license": "MIT"` in its package metadata and identifies `Copyright © 2013-24 David J. Bradshaw` in its README. Neither the installed release nor its matching repository tag contains a separate LICENSE file. Unmodified publisher metadata and README are retained in `runtime/`.

`runtime/iframe-resizer-4.4.5-MIT-supplement.txt` is an **assembled notice**, using the standard SPDX MIT text and the publisher's copyright statement. It is not represented as an original upstream file, and it does not use the license from an older or newer package version. The unchanged SPDX template is retained as `templates/SPDX-MIT.txt`, SHA-256 `b05785f9f18e6716bab63424b11454513b9943a222595b70411009202fc592b5`.

Sources checked on December 2, 2026:

- [Exact release package metadata](https://raw.githubusercontent.com/davidjbradshaw/iframe-resizer/v4.4.5/package.json)
- [Exact release copyright statement](https://raw.githubusercontent.com/davidjbradshaw/iframe-resizer/v4.4.5/README.md)
- [npm's SPDX license-field convention](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#license)
- [SPDX MIT license text](https://spdx.org/licenses/MIT.html)

This closes the missing text in this delivery's notice inventory. It does not assert an additional grant from the publisher or certify general legal compatibility. The upstream omission remains explicitly recorded. Changing the dependency version requires rechecking the declaration and copyright; the supplement is restricted to 4.4.5.

## Regeneration

After installing both dependency sets and building both frontends and the backend, run `python tools/collect_dependency_licenses.py`. The script reconstructs the supplement from publisher evidence, checks notice coverage for each bundle and writes the inventory. It fails if a bundled package has no copied notice or supported supplement. `tools/package_delivery.py` verifies the recorded notice hashes before packaging.

UCI Iris data attribution is separate: see `benchmarks/iris/README.md`.
