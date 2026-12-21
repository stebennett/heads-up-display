#!/bin/sh
# Starts a release: bumps the version in package.json on a new branch and opens a pull request.
# Usage: scripts/release.sh patch|minor|major|X.Y.Z   (run by `just release`)
# Once the pull request is merged, `just tag` pushes the vX.Y.Z tag that publishes the release.
set -eu
cd "$(dirname "$0")/.."

bump="${1:-patch}"
case "$bump" in
  patch|minor|major) ;;
  *) echo "$bump" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' \
       || { echo "Expected patch, minor, major or X.Y.Z, got '$bump'." >&2; exit 1; } ;;
esac

[ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first." >&2; exit 1; }
[ "$(git branch --show-current)" = main ] || { echo "Switch to main first." >&2; exit 1; }
git fetch --quiet origin main --tags
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] \
  || { echo "main is not the same as origin/main: pull or push first." >&2; exit 1; }

npm run --silent lint && npm run --silent typecheck && npm test --silent

old="$(node -p "require('./package.json').version")"
tag="$(npm version "$bump" --no-git-tag-version)"   # updates package.json and package-lock.json
if git rev-parse --quiet --verify "refs/tags/$tag" >/dev/null; then
  git checkout -- package.json package-lock.json
  echo "Tag $tag already exists." >&2
  exit 1
fi

git switch --quiet -c "release/$tag"
git commit --quiet -m "Release $tag" -- package.json package-lock.json
git push --quiet -u origin "release/$tag"
gh pr create --base main --title "Release $tag" \
  --body "Bumps the version from $old to ${tag#v}. After merging, run \`just tag\` on main to publish the release."
echo "Opened the release pull request for $tag. Once it is merged: git switch main && git pull && just tag"
