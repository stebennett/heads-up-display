#!/bin/sh
# Compiles the Mac Calendar widget's helper when its source has changed.
# Needs Apple's command line tools (xcode-select --install).
set -e
cd "$(dirname "$0")/../widgets/mac-calendar"
[ bin/calendar-helper -nt calendar-helper.swift ] && exit 0
mkdir -p bin
swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos14.0" calendar-helper.swift -o bin/calendar-helper
