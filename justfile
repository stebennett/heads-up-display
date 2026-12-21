default:
    @just --list
install:
    npm ci
build:
    npm run build
typecheck:
    npm run typecheck
test:
    npm test
check: typecheck test
package: check
    npm run package
start:
    npm start
displays:
    npm run displays
clean:
    rm -rf dist out
