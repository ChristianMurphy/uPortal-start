#!/usr/bin/env bash
# Points a deployed portal at the test directory (directory.mjs):  configure.sh <tomcat directory>
# Restart Tomcat afterwards. A new tomcatDeploy and tomcatConfig undo it.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tomcat="$1"
cp "$here/directoryContext.xml" "$tomcat/webapps/uPortal/WEB-INF/classes/properties/contextOverrides/"
grep -q '^ldap.defaultLdapContext.url=' "$tomcat/portal/uPortal.properties" ||
    cat >> "$tomcat/portal/uPortal.properties" <<'P'

ldap.defaultLdapContext.url=ldap://localhost:1390
ldap.defaultLdapContext.baseDn=dc=example,dc=edu
ldap.defaultLdapContext.user=cn=portal
ldap.defaultLdapContext.password=portal

# changed-attribute.spec.ts waits for this. The default is 900.
org.apereo.portal.cache.region.org.apereo.services.persondir.USER_INFO.merged=ttl=30

# For cas-attributes.spec.ts
org.apereo.portal.security.cas.assertion.copyAttributesToUserAttributes=true
org.apereo.portal.security.oauth.IdTokenFactory.customClaims=badge,eduPersonAffiliation,employeeType
P
