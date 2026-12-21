#!/bin/sh
# Tags main with the version in package.json and pushes the tag, which runs the release workflow.
# Run by `just tag`, after the pull request from `just release` is merged.
set -eu
cd "$(dirname "$0")/.."

[ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first." >&2; exit 1; }
[ "$(git branch --show-current)" = main ] || { echo "Switch to main first." >&2; exit 1; }
git fetch --quiet origin main --tags
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] \
  || { echo "main is not the same as origin/main: run git pull first." >&2; exit 1; }

tag="v$(node -p "require('./package.json').version")"
if git rev-parse --quiet --verify "refs/tags/$tag" >/dev/null; then
  echo "Tag $tag already exists: run just release to bump the version first." >&2
  exit 1
fi

git tag -a "$tag" -m "Release $tag"
git push --quiet origin "$tag"
echo "Pushed $tag. Follow the release at https://github.com/$(gh repo view --json nameWithOwner -q .nameWithOwner)/actions"
