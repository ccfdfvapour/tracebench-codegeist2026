# Registered native Forge app

This app was created through the official rovo-agent-rovo template and uses native UI Kit for its Jira issue panel. `src/frontend.jsx` is the presentation source. The review engine, Bridge integrity checks and backend are shared with the sibling `codegeist-tracebench` package.

Run the dependency, test and build commands in the repository README before `npm run sync` here. Generated `src/tracebench.js`, `src/generated/review.js` and `src/generated/iris.json` are produced locally; SYNC_REPORT.json records their hashes. Do not hand-edit generated files.

For the registered owner, run Forge lint from this directory before deployment. Development is the normal iteration target. The production release exists for judge distribution, subject to the distribution console settings. Other developers need their own officially registered app identity; the current sync script deliberately refuses a different app unless explicitly adapted by its owner.

The code uses official Forge SDKs and only read:jira-work/storage:app scopes. It requests current-user issue access on every operation; saving requires issue edit permission. Packet reads recompute and compare complete content. Conditional writes preserve existing records.

The read-only Rovo GET action returns computed check levels and explicit interpretation limits. It does not return author notes or model names and cannot comment, transition or approve. Read CLOUD_VALIDATION.md for observed live behavior and remaining tests.
