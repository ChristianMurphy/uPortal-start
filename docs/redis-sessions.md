# Tests with sessions in Redis

uPortal can keep its sessions in Redis (`uPortal-session` in uPortal). The CI doesn't run the specs that
way. Run them after a change to what the portal or a portlet keeps in the session:

1. Start a Redis server of your own, because the specs leave sessions in it:
   `redis-server --port 6399 --save ''`
2. Add these lines to `uPortal.properties` in `portal.home`:

   ```properties
   org.apereo.portal.session.redis.host=127.0.0.1
   org.apereo.portal.session.redis.port=6399
   ```

3. Start Tomcat with `ORG_APEREO_PORTAL_SESSION_STORETYPE=redis` in its environment.
4. Run the specs with `SESSION_STORE=redis`. They read the portal's session cookie, which Spring Session
   calls `SESSION`:

   ```console
   $ SESSION_STORE=redis npx playwright test --config=tests/uportal-pw.config.ts
   ```

These fail, because of limits that uPortal's `uPortal-session/README.md` describes:

- `pluto-testsuite.spec.ts`: the two "External Application Scoped Attribute Test"
- `user-locale.spec.ts` and `user-locale-component.spec.ts`: a guest's choice of language

`two-session-layout.spec.ts` can fail, too: one of two saves at the same moment gets a 500.

Restart Tomcat without the variable afterwards.
