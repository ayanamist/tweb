# Maintaining the personal fork

Scope as of 2026-12-25, TelegramOrg/Telegram-web-k master at `9d427e76a`, Node 24 and pnpm 12.30.1.

## Branches and publication

Keep personal commits on `my`. The current checkout uses `upstream` for TelegramOrg/Telegram-web-k and `fork` for the public ayanamist/tweb. Check remotes in every clone before fetching or pushing. Never publish private changes or deployment notes to a public remote. To host privately, use a separate private repository with master initialized from upstream, my as its default branch and Actions enabled. In Actions, origin means the repository running the workflow. Keep master fast-forward only. Never force push or rebase published personal history.

## Local sync

The maintainer checkout reserves `origin` for private hosting. Use repository-local `rerere.enabled=true` and `rerere.autoupdate=false` to reuse resolutions without staging them. Set `pull.ff=only`, `branch.master.rebase=false` and `branch.my.rebase=false`. Use the explicit merge script for upstream integration.

Start with a clean my checkout. Check for upstream history rewrites before merging. The example uses this checkout's remote names. For another clone substitute its verified TelegramOrg remote.

```bash
git status -sb
git remote -v
git fetch --no-tags upstream refs/heads/master &&
  git merge-base --is-ancestor master FETCH_HEAD &&
  bash scripts/sync-upstream.sh FETCH_HEAD
```

Stop if the ancestry check fails. If already merged there is nothing to commit. Otherwise the script leaves a pending merge. Review `git status`, `git diff --cached --stat` and `git diff --name-only --diff-filter=U`. Resolve source conflicts individually. Preserve the pnpm pin, [media behavior](message-media-ttl.md), [copying and forwarding](#message-copying-and-forwarding), [ad handling](sponsored-bubbles.md), Docker overlay and fork rules. Compare upstream AGENTS.md edits with [moved sections](agent-reference.md) and carry them into the corresponding topic. Keep the entry under 32,768 bytes. Review any workflow changes before publication. To abandon a pending merge use `git merge --abort`.

```bash
git diff --cached --check
wc -c AGENTS.md
git ls-files ':(top,glob)public/*'
pnpm install --frozen-lockfile
pnpm build
git status --short
git commit -m "Merge TelegramOrg/Telegram-web-k master"
git log --first-parent -5 --oneline
```

Commit only after successful verification. Keep generated files out of the index. To advance local master, switch to it after committing, run `git merge --ff-only my^2`, then switch back to my. This assumes the latest my commit is the sync merge.

## Release files and automation

Upstream Build commit `2e4bbb52b` mixes bundles with version and changelog changes. Keep the commit history. At the baseline, 1,500 root-level hashed files plus public/index.html were removed from my. The sync script removes those patterns from the merge index and checkout, including modify/delete conflicts. Gitignore alone cannot exclude tracked files. Keep public subdirectories, version, manifests, embed and snapshot HTML, recorder and codec dependencies. Review new root files manually. If Vite naming changes, update the script and .gitignore together. A matching filename alone cannot distinguish a hand-authored asset, so avoid using release names for source files.

Use `pnpm build`. Vite disables copyPublicDir. Serve public with dist overlaid last, as in [the production Dockerfile](../.docker/Dockerfile_production). Upstream build.js writes back into public and can perform release operations. See [self-hosting](self-hosting.md).

[Sync upstream](../.github/workflows/sync-upstream.yml) runs on my at 20:00 UTC (04:00 Singapore the next day) or via manual dispatch. The read-only job checks ancestry and builds the merged tree. A separate write job repeats the merge from the original checkout, compares tree IDs and pushes both refs atomically without force. No update means no build or push. On workflow or sync-script changes, conflict, build failure, changed upstream tip or rejected push, inspect the Actions log and retry locally. The workflow does not deploy. A mirror already behind when my is up to date needs a separate fast-forward. Check inherited workflows and repository permissions before enabling Actions.

## Message copying and forwarding

On `my`, preserve `noforwards` as the signal to [send a copy](../src/lib/appManagers/utils/messages/sendProtectedCopy.ts) of protected text, photos and documents. Keep caption formatting and exclude copied IDs from native forwarding. Telegram may reject reused media references or native forwards of other protected media.

The flag alone must never block copying or saving media. Chat bubbles and the worker share [forwarding rules](../src/lib/appManagers/utils/messages/canForwardMessage.ts) that exclude service messages and anchored placeholders.

```bash
pnpm test --run src/tests/{protectedMessageForwarding,richMessageForwarding,forwardEphemeralSplit}.test.ts
```
