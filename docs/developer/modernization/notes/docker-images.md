# A CI job for the Docker images

Branch `ci/docker-images-r2` in uPortal-start, on `feat/uportal-6` at `92c21aac2`, after the switch to
jakarta. It has the commits of `ci/docker-images`, which started at `8848339c1`. uPortal has no branch of
either name. The job then builds uPortal's `feat/uportal-6`.

## What wasn't tested

* The images on arm64, and with a database other than HSQLDB.
* The nightly schedule. GitHub starts schedules from the default branch only.

## What was broken

| Fault | Fix |
| --- | --- |
| The CLI image lacked `gradle.properties.example`, which `buildSrc` reads. Every task in it failed | In landing 36 |
| `./gradlew dockerBuildImages`, the README's command for all three, fails with Gradle 9: "Task ':dockerBuildImageWeb' uses this output of task ':dockerBuildImageCli' without declaring an explicit or implicit dependency" | The tasks have an order |
| The demo image started Tomcat even when `dataInit` had failed, and ran a portal without tables | `etc/docker/demo.sh` stops, and the container with it |

## The job

`Docker images` runs `portalInit`, `dockerBuildImages` and `tests/docker/check-images.sh`:

| Image | Check |
| --- | --- |
| `apereo/uportal` | Its own health check passes. `student` signs in, and a wrong password doesn't. The guest page has portlets |
| `apereo/uportal-cli` | It imports a portlet definition with another description. An export before the import has the old one, and an export after it the new one |
| `apereo/uportal-demo` | It fills its own database. The checks of the portal image pass |

It runs nightly, by hand, and on the integration and staging branches when a push changes a file of
the workflow's `paths`. The images are built with those files. The data and the overlays' other files
are in the images too, but they aren't on the list, because they change often.

The check changes the description of the calendar portlet in the database on the host, so a second run
needs `portalInit` first.

The images don't contain `~/.m2`. The script mounts uPortal's directory of it, read-only, so that the
CLI and demo images find a uPortal that isn't on Maven Central.

GitHub answers 404 to a manual start of a workflow that has never run. The scratch branch
`ci/docker-images-jakarta` has a temporary push trigger for that reason. It isn't to be merged.

## Results

| Run | uPortal | Tomcat | Result |
| --- | --- | --- | --- |
| 51494787193, `ci/docker-images` at `c913f03` | `feat/uportal-6`, before the switch | 9.0.122 | passed, in 21 minutes |
| 51494790139, with `build/jakarta-switch` merged at `99ef82d` | its `build/jakarta-switch` | 10.1.63 | passed, in 20 minutes |
| 51504345760, `ci/docker-images` at `6f13b46`, its last head | `feat/uportal-6`, before the switch | 9.0.122 | passed. The job of the images took 14 minutes |

The images are 3.0 GB (portal) and 3.6 GB (CLI and demo). The numbers are about the same in every run.

On the machine I worked on, the demo image failed. `npmInstall` of the uPortal overlay stopped with
"Exit handler never called!", behind the proxy there. All CI runs passed it.

## Seen and not changed

* The build of the images fails in a shell without a UTF-8 locale, because file names under
  `tests/db/equivalence` are Unicode. `LC_ALL=C.UTF-8` is enough.
* The biggest layer of the CLI image is the deployed Tomcat with every webapp, 1.4 GB. The next is the
  JDK of the base image, 0.3 GB.
