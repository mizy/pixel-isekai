#!/bin/sh
# Run against the index in the commit hook or a temporary index for the outgoing revision.
set -eu
cd "$(git rev-parse --show-toplevel)"
base=$(git rev-parse --verify "${1:?missing base revision}^{commit}")
tree=$(git write-tree)
root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git archive --format=tar -o "$tmp/index.tar" "$tree"
mkdir "$tmp/project"
tar -xf "$tmp/index.tar" -C "$tmp/project"

# Prior fixtures must still pass against the new rules, even when edited together.
set -- tests/architecture 'tests/integration/*.contract.mjs'
if ! git diff --quiet "$base" "$tree" -- "$@" scripts/architecture .github/workflows .githooks; then
  removed=$(git diff --no-renames --diff-filter=D --name-only "$base" "$tree" -- "$@" scripts/architecture)
  if [ -n "$removed" ]; then
    echo "Removed architecture safeguards: $removed" >&2
    exit 1
  fi
  git archive -o "$tmp/previous.tar" "$base" tests/architecture
fi

# Never let git commands from tests see the caller's index or unstaged files.
unset $(git rev-parse --local-env-vars)
cd "$tmp/project"
git init -q
git add -f .
ln -s "$root/node_modules" node_modules
if [ -f "$tmp/previous.tar" ]; then
  echo 'Checking previous architecture fixtures against proposed rules'
  tar -xf "$tmp/previous.tar"
  node --test tests/architecture/*.test.mjs
  node scripts/architecture/contracts.mjs
  git restore --worktree -- tests/architecture
fi
node scripts/architecture/verify.mjs
checks=$(git -C "$root" rev-parse --absolute-git-dir)/release-checks
mkdir -p "$checks"
printf '%s\n' "$tree" > "$checks/verified-tree"
