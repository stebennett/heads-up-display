default:
    @just --list
install:
    npm ci
build:
    npm run build
lint:
    npm run lint
typecheck:
    npm run typecheck
test:
    npm test
check: lint typecheck test
package: check
    npm run package
# Bump the version (patch, minor, major or X.Y.Z) and open a release pull request
release bump="patch":
    sh scripts/release.sh {{bump}}
# After the release pull request is merged: tag main, which publishes the release
tag:
    sh scripts/tag-release.sh
start:
    npm start
# Development only: run the bar in a floating window, leaving the screens alone
window:
    npm run window
displays:
    npm run displays
clean:
    rm -rf dist out
