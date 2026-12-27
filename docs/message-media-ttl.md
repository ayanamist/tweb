# Message media TTL

Scope: local changes based on commit `9d427e76a`, 2026-12-25.

Message media `ttl_seconds` is ignored by application behavior: media remains eligible for display, reply/dialog previews, local media filtering and forwarding subject to other restrictions. Reading media no longer clears its photo/document locally based on this field. Input-media helpers no longer propagate or explicitly set it. Generated protocol definitions remain unchanged for wire compatibility. Existing user changes disabling self-destructing media presentation in bubbles and reply text are preserved.

Evidence: source search and diff review across appMessagesManager, appDialogsManager, replyContainer and message/media helpers. The first-screen photo sizing regression expectation now treats a photo carrying ttl_seconds as an ordinary photo.

Limitations: this changes local client behavior only. Server-side expiration/deletion, unavailable media, and other clients' actions are unaffected. No login or media retrieval verification was performed. pnpm and node_modules are absent locally; tests and lint have not run.

Verification follow-up on 2026-12-25: dependencies are now installed using pnpm 12.30.1; `pnpm build` passed, including the updated photo sizing regression, the full test suite (10,916 passed, 63 skipped), typecheck and production bundle checks. `pnpm lint` and `git diff --check` passed. No signed-in validation was performed.

Verification: `git diff --check`; `rg -n ttl_seconds src --glob '!layer.d.ts' --glob '!schema*' --glob '!vendor/**'`. When dependencies are available, run `pnpm exec vitest run src/tests/firstScreenHistory.test.ts`, `pnpm lint`, and `pnpm typecheck`.

## History cache retention (2026-12-27, based on ed5a2994e)

AppMessagesManager keeps delivered history messages with `media.ttl_seconds > 0` across deletion updates, direct cache deletion and peer storage flushes. Zero and absent TTLs follow normal deletion rules, including in mixed batches. The update filter runs before deletion bookkeeping and history events. Peer flushes keep the message and its references but still reset history slices. Temporary sends and scheduled storage keep their normal lifecycle.

This covers in-memory message entries only. Account resets, client restarts, replacement data and eviction of media files remain outside this guarantee. Retained messages consume memory until the cache is reset.

Verification passed with installed dependencies: `node_modules/.bin/vitest run src/tests/{deleteMessagesOfSeveralChats,appManagerCacheRaces,pendingIdsPerChat,deleteMessagesAlbums,scheduledDeleteNamespace}.test.ts` (65 tests), `node_modules/.bin/tsc --noEmit`, and targeted oxlint. No signed-in verification.
