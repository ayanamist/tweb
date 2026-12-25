# Sponsored chat bubbles and bot headers

Local build based on `9d427e76a`, 2026-12-25. In `appMessagesManager.ts`, `isSponsoredHidden()` always returns true. Both channel bubbles and bot headers receive `messages.sponsoredMessagesEmpty` before any ad request. This local override leaves server account preferences untouched.

Run `node_modules/.bin/vitest run src/tests/businessLinksIntroAds.test.ts` to check both peer types and the absence of ad requests. This covers manager behavior only.
