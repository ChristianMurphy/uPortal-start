#!/usr/bin/env bash
#
# Builds the web components of uPortal and of its notifications from fixed commits, and installs
# them into the local Maven repository as -SNAPSHOT webjars. For a test branch, until both have a
# release on Maven Central. Then this script, its steps in the workflows and the two -SNAPSHOT
# versions in gradle.properties.example go.
#
# Needs git, Node.js 24 with npm, and the jar command of a JDK. Takes about a minute.
# Usage: build-component-snapshots.sh
# Environment: M2, the local Maven repository (default ~/.m2/repository).
#
set -euo pipefail

WEB_COMPONENTS=https://github.com/ChristianMurphy/uPortal-web-components
WEB_COMPONENTS_SHA=2ec3196fc8628a4fdd0f72fb5bae8565d99d4785
NOTIFICATION=https://github.com/ChristianMurphy/notification-web-components
NOTIFICATION_SHA=5399e57e9b1e684439d3b8e61d778ff950d81ed9

# On Windows, Java takes the home directory from USERPROFILE, and bash can have another one
home=$HOME
if [ -n "${USERPROFILE:-}" ] && command -v cygpath > /dev/null; then
  home=$(cygpath -u "$USERPROFILE")
fi
M2=${M2:-$home/.m2/repository}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# checkout <repository> <commit> <directory>
checkout() {
  git init --quiet "$work/$3"
  git -C "$work/$3" fetch --quiet --depth=1 "$1" "$2"
  git -C "$work/$3" checkout --quiet --detach FETCH_HEAD
  if [ "$(git -C "$work/$3" rev-parse HEAD)" != "$2" ]; then
    echo "$1 has no commit $2" >&2
    exit 1
  fi
}

# install_webjar <directory of an npm package>: the layout of webjars.org for the type NPM
install_webjar() {
  local name version artifact jar target
  name=$(node -p 'require(process.argv[1]).name' "$1/package.json")
  version=$(node -p 'require(process.argv[1]).version' "$1/package.json")-SNAPSHOT
  artifact=uportal__${name#@uportal/}
  jar=$work/jar/$artifact
  target=$M2/org/webjars/npm/$artifact/$version
  mkdir -p "$jar/META-INF/resources/webjars/$artifact/$version" "$target"
  cp "$1/package.json" "$jar/META-INF/resources/webjars/$artifact/$version/"
  cp -r "$1/dist" "$jar/META-INF/resources/webjars/$artifact/$version/"
  jar --create --file "$target/$artifact-$version.jar" -C "$jar" META-INF
  cat > "$target/$artifact-$version.pom" <<POM
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>org.webjars.npm</groupId>
  <artifactId>$artifact</artifactId>
  <version>$version</version>
</project>
POM
  echo "Installed org.webjars.npm:$artifact:$version in $target"
}

checkout "$WEB_COMPONENTS" "$WEB_COMPONENTS_SHA" web-components
(
  cd "$work/web-components/webcomponents"
  npm ci --no-audit --no-fund
  npm run build
  npm run package
)
for package in "$work"/web-components/webcomponents/build/packages/*/; do
  install_webjar "${package%/}"
done

checkout "$NOTIFICATION" "$NOTIFICATION_SHA" notification
(
  cd "$work/notification"
  npm ci --no-audit --no-fund
  npm run build
)
for package in "$work"/notification/@uportal/*/; do
  install_webjar "${package%/}"
done
