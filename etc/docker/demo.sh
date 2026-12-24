#!/bin/sh

# Start the embedded HSQL database, create the schema, import all the data
# (without its tables, the portal can't answer)
./gradlew --no-daemon hsqlStart dataInit || exit 1

# Start the Tomcat container
.gradle/tomcat/bin/catalina.sh run
