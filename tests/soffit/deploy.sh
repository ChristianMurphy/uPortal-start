#!/usr/bin/env bash
# Compiles a small soffit and puts it into a Tomcat that has uPortal:
#     tests/soffit/deploy.sh .gradle/tomcat [<uPortal-soffit-renderer jar>]
# The renderer isn't in uPortal's WAR. Its default is the jar of the same version in ~/.m2. The other
# libraries come from uPortal's WAR. To take the soffit out, delete webapps/e2e-soffit.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tomcat=$(cd "$1" && pwd)
lib="$tomcat/webapps/uPortal/WEB-INF/lib"

core=$(basename "$lib"/uPortal-soffit-core-*.jar .jar)
version=${core#uPortal-soffit-core-}
renderer=${2:-$HOME/.m2/repository/org/jasig/portal/uPortal-soffit-renderer/$version/uPortal-soffit-renderer-$version.jar}

build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
webapp="$build/e2e-soffit"
cp -R "$here/webapp" "$webapp"
mkdir -p "$webapp/WEB-INF/lib"
cp "$renderer" "$webapp/WEB-INF/lib/"
# What the renderer needs (its build.gradle and that of uPortal-soffit-core)
for name in uPortal-soffit-core jjwt-api jjwt-impl jjwt-jackson jackson-annotations jackson-core jackson-databind \
    spring-aop spring-beans spring-context spring-core spring-expression spring-web spring-webmvc \
    spring-security-core spring-security-crypto spring-security-web \
    micrometer-commons micrometer-observation slf4j-api jcl-over-slf4j commons-lang3 jakarta.annotation-api; do
    cp "$lib/$name"-[0-9]*.jar "$webapp/WEB-INF/lib/"
done

"${JAVA_HOME:+$JAVA_HOME/bin/}javac" --release 21 -Xlint:all,-classfile,-processing -Werror -proc:none \
    -cp "$(printf '%s:' "$webapp"/WEB-INF/lib/*.jar "$tomcat"/lib/servlet-api.jar)" \
    -d "$webapp/WEB-INF/classes" "$here"/src/hello/*.java
rm -rf "$tomcat/webapps/e2e-soffit"
# In one step, so that a running Tomcat doesn't deploy half of it
mv "$webapp" "$tomcat/webapps/e2e-soffit"
echo "Deployed $tomcat/webapps/e2e-soffit. Start Tomcat now, or wait until it finds it."
