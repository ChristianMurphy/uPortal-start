#!/bin/sh

# Start the embedded HSQL database with the data.  The image has a dump of it if one fitted when it was
# built (etc/db/dump.sh).  Otherwise, or after a change of the data or the settings, create the schema
# and import all the data, which takes longer (without its tables, the portal can't answer)
DB_DUMP_DIR=db-dumps etc/db/dump.sh load hsqldb ||
    ./gradlew --no-daemon hsqlStart dataInit || exit 1

# Start the Tomcat container.  With exec it gets the SIGTERM of `docker stop`, which a shell doesn't
# pass on
exec .gradle/tomcat/bin/catalina.sh run
