# A soffit on a page of the portal

Branch `test/soffit-end-to-end` in uPortal-start, from `feat/uportal-6` at `a570f5e5b`. uPortal has no
change.

`tests/soffit` has a small soffit and one spec. uPortal's own tests cover the connector and the renderer
apart from each other, and no test had both in a running portal. It is kept small, because the future of
soffits is open.

* The soffit follows `docs/developer/soffits/minimal_soffit.md`. It has a class with `@SoffitApplication` and a
  `view.jsp`, on uPortal's `uPortal-soffit-renderer`. `deploy.sh` compiles it and puts it into Tomcat as
  `e2e-soffit`, like the portlet of `tests/failing-portlet`. All of its libraries are
  uPortal's own.
* The spec publishes the Soffit Connector with the address of the soffit, signs in as a new user and opens
  the page. The markup has the user's name, mail address and groups, a preference, the mode and the title.
  The soffit can only know them from the portal's request.
* The soffit reads the tokens with uPortal's library and takes the keys from the portal's settings. So the
  spec doesn't depend on the way the tokens are signed or encrypted. A change on both sides at once keeps it
  passing.

## Evidence

On HSQLDB and JDK 21 with Chromium 1243, with uPortal at `feat/uportal-6` and the changes of
`test/export-import-round-trip`, the spec passes. Without the four `include…` preferences the portal sends no
tokens. The page then has `FAILED! statusCode=500`, and the spec fails.

## In CI

The Integration workflow deploys the soffit in its job for the full Playwright suite on HSQLDB and sets
`SOFFIT=required`. Elsewhere the spec is skipped.

## Proposed LOG rows

| ID | Area | Finding | Resolution |
| --- | --- | --- | --- |
| MOD-I? | Soffit | No test had a soffit in a running portal. | **Done** (`test/soffit-end-to-end`): one smoke test in Integration. |
