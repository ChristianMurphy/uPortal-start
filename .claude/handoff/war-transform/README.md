# Handoff for uPortal: build/war-transform

These patches apply to ChristianMurphy/uPortal. They were made on `feat/uportal-6` at f3c9d78.
Apply them on the uPortal branch `build/war-transform` with `git am`.

* `0001-docs-describe-the-jakarta-transform-of-portlet-WARs-.patch`: the UPGRADING-6.0 section
  for the opt-in portlet WAR transform. Applied on uPortal's `build/war-transform` as 071974fd4f.
* `0002-docs-say-that-javax.annotation-must-come-from-shared.patch`: corrects that section after
  the review (`javax.annotation` comes from `shared/lib` on Tomcat 10.1). Apply it on top of
  071974fd4f. `vale.sh docs`, `remark`, the commit check and `vale.sh commits` pass.
