# Native app dependency notices

`runtime-index.json` inventories the registered app's locked, installed production dependencies. It includes 438 package instances and SHA-256 values for 290 distinct copied or explicitly assembled notice files. The archive does not include node_modules.

25 package instances (including repeated nested packages) have no standalone LICENSE/COPYING/NOTICE in their installed publisher package. Their names, versions and declared license identifiers are retained in `withoutNoticeFile`. This is a disclosed source-package inventory gap, not a claim that their licensing requirements do not apply. No third-party code is relicensed under TraceBench's MIT license.

The iframe-resizer4.4.5 supplement is clearly marked as assembled from the publisher's MIT declaration, its copyright statement and standard MIT text, with the publisher README/package metadata retained as provenance. It is not represented as a publisher-provided LICENSE.

Regenerate using `python ../codegeist-tracebench/tools/collect_native_notices.py` after installing the lockfile. This inventory is not a legal compatibility certification. Atlassian SDK and platform terms remain applicable separately. Shared engine dependency notices also exist in `../codegeist-tracebench/licenses` relative to the app directory.
