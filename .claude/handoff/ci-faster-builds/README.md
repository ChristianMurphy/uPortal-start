# Handoff for ci/faster-builds

The diff here is uPortal commit 0347832f5 (staged.sh, its table test and one workflow as an
example). Port the same logic to the copy of staged.sh in this repository. It is reference
material and does not land.

The three numbered patches are from the uPortal half of this topic, made for this repository on
feat/uportal-6 at 56c8c36. Apply them with `git am` on top of your own work, or port them by
hand where they conflict: the topic skip in staged.sh, install-browsers.sh, and max-parallel 6
for the G-migrate pairs.
