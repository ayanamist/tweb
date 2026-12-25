#!/usr/bin/env bash
# Prepare the merge only. Inspect and build before committing.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
[[ $(git branch --show-current) == my && -z $(git status --porcelain) ]] || {
  echo "Start on a clean my branch" >&2
  exit 1
}
target=$(git rev-parse --verify "${1:-upstream/master}^{commit}")
if git merge-base --is-ancestor "$target" HEAD; then
  echo "Already merged"
  exit 0
fi
git merge --no-overwrite-ignore --no-ff --no-commit "$target" || {
  git rev-parse --verify MERGE_HEAD >/dev/null || exit 1
}

# Only root-level release files. Include unmerged index entries (modify/delete).
node --input-type=module <<'JS'
import {execFileSync} from 'node:child_process';
const paths = execFileSync('git', ['ls-files', '-z', '--deduplicate', 'public/'], {encoding: 'utf8'}).split('\0');
const bundles = paths.filter(path => /^public\/(index\.html|[^/]+-[\w-]{8}\.(js|css|js\.map|css\.map|wasm|png|mesh|svg|woff2|bin))$/.test(path));
if(bundles.length) {
  execFileSync('git', ['--literal-pathspecs', 'rm', '-qf', '--pathspec-from-file=-', '--pathspec-file-nul'], {input: bundles.join('\0') + '\0'});
}
JS
git write-tree >/dev/null
if ! git diff --cached --exit-code --name-only --diff-filter=A -- ':(top,glob)public/*'; then
  echo "Review unexpected public files before committing" >&2
  exit 1
fi
test "$(wc -c < AGENTS.md)" -le 32768
