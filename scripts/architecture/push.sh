#!/bin/sh
# Test the commit being sent, even if the checkout or index has changed.
set -eu
cd "$(git rev-parse --show-toplevel)"
sha=$(git rev-parse --verify "${1:?missing push revision}^{commit}")
tree=$(git rev-parse "$sha^{tree}")
checks=$(git rev-parse --absolute-git-dir)/release-checks
out="$checks/$sha"
mkdir -p "$out"
root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# A merge, fast-forward or another checkout may have skipped this local commit hook.
if [ "$(cat "$checks/verified-tree" 2>/dev/null || :)" != "$tree" ]; then
  (
    export GIT_INDEX_FILE="$tmp/index"
    git read-tree "$sha"
    sh scripts/architecture/gate.sh "$sha^"
  )
fi
if [ -f "$out/passed" ]; then
  echo "Chrome already passed for $sha"
  exit 0
fi

git archive -o "$tmp/site.tar" "$sha"
mkdir "$tmp/site"
tar -xf "$tmp/site.tar" -C "$tmp/site"
unset $(git rev-parse --local-env-vars)
cd "$tmp/site"
ln -s "$root/node_modules" node_modules
export BASE_PATH=/pixel-isekai/ GITHUB_SHA="$sha"
node node_modules/vite/bin/vite.js build
# Iteration pushes only build the site. Run Chrome explicitly for release review.
if [ "${2:-}" != "--playtest" ]; then
  echo "Build passed. Manual Chrome review: sh scripts/architecture/push.sh $sha --playtest"
  exit 0
fi
node scripts/architecture/preview-test.mjs
cp .verify/v17-playtest-report.json "$out/"
printf '%s\n' "$sha" > "$out/passed"
