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
start:
    npm start
displays:
    npm run displays
clean:
    rm -rf dist out
