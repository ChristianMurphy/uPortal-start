# Handoff: admin-portlet-specs (specs of the built-in portlets before their rewrite)

The branch is `test/admin-portlet-specs`, in uPortal-start only. ADR 0012 in uPortal replaces
uPortal's built-in portlets with server-rendered pages and web components. This branch lists what
the Playwright specs cover today and adds the specs that are missing.

Read from uPortal `29f02cbbf` and uPortal-start `835cb4c54`. The column "Spec today" includes the
specs of this branch.

## How to read the tables

* **Published as** gives the functional name (fname) in `data/base` or `data/quickstart`.
* **Render only** means that `portlet-modes.spec.ts` opens the portlet in every mode and window
  state and checks that it renders without an error. That spec doesn't check any behaviour. It
  opens every published portlet. The table mentions it only where nothing else covers one.
* **Component** is the web component in `uPortal-webcomponents/src/components` that replaced the
  portlet. The published channel is then a `WebComponent` channel, and the old portlet code still
  exists but nothing publishes it.
* **Size** is a guess for the rewrite from the lines of JSP, flow and controller code and the number
  of views. S is one or two simple views. M is a few views, or one with much script. L is many views
  or shared subflows. The numbers are JSP lines, then Java lines of the portlet's own package.

## The 37 portlets

| Portlet | Published as | Spec today | Missing paths | Component | Size |
| --- | --- | --- | --- | --- | --- |
| AttributeSwapperPortlet | `AttributeSwapper` | `attribute-swapper.spec.ts` | none known | none | S (101 and the lookup) |
| ExitFragmentAdministration | `fragment-admin-exit` | `fragment-administration.spec.ts` | none known | none | S (35) |
| Favorites | `favorites` | `favorites.spec.ts` | none known | `up-favorites` | done |
| WebComponent | many fnames | `web-component-channel.spec.ts` | none known | is the channel type | keep |
| PortletMarketplace | `portletmarketplace` | `portlet-marketplace.spec.ts` | a saved rating (broken today), screenshots, release notes | none | L (1777, 619) |
| FragmentAdministration | `fragment-admin` | `fragment-administration.spec.ts` | none known | none | S (51) |
| ImportExportPortlet | `ImportExportPortlet` | `import-export.spec.ts` | other entity types, a file that can't be imported | none | M (405, 148) |
| IFrame | `uportal-home-page` | render only | the frame's address and its attributes | none | S (32, 149) |
| Image | `admin-feature` and 5 more | render only | the image, its link and its captions | none | S (32, 86) |
| Error | `error` | render only | the user's view and the administrator's view with the stack trace | none | S (198) |
| GroupsAdministration | `groupsmanager` | `groups-manager.spec.ts` | permissions of a group, cancel, search from the first page | none | L (647 and the selector) |
| PortletAdministration | `portlet-admin` | `portlet-manager.spec.ts`, `portlet-editing.spec.ts` | publishing dates, maintenance message, filters by state and category | none | L (1968, 2708) |
| PortalAdministration | `portal-administration` | render only | the links to the tools, the skin link | none | S (114) |
| PermissionsAdministration | `permissionsmanager` | `permissions-manager.spec.ts`, `permissions-lookup.spec.ts` | breadcrumbs | none | L (1281) |
| SqlQuery | not published | `sql-query.spec.ts`, `cache-manager.spec.ts` | both charts | none | M (500, 379) |
| Statistics | `statistics` | `statistics.spec.ts` | the reports' forms and charts (broken today) | none | L (611, 2614) |
| PortalActivity | `portal-activity` | `portal-activity.spec.ts` | the list of searches | none | M (120, 406) |
| Snooper | `snooper` | `snooper.spec.ts` | none known | none | S (179) |
| UserLocale | `user-locales-selector` | `user-locale.spec.ts`, `user-locale-component.spec.ts` | none known | `up-user-locale` | done |
| ToggleResourcesAggregation | `toggle-resources-aggregation` | render only | another session has it | none | S (62) |
| CacheManager | `cache-manager` | `cache-manager.spec.ts`, `user-administration.spec.ts` | empty every cache | none | M (290) |
| UserAdministration | `user-administration` | `user-administration.spec.ts`, `user-details.spec.ts` | editing a permission from here | none | L (595, and edit-account 284) |
| SelfEditAccount | `passwordmgr` | `self-edit-account.spec.ts`, `self-edit-account-component.spec.ts` | none known | `up-self-edit-account` | done |
| ResetMyLayout | `reset-my-layout` | `reset-my-layout.spec.ts` | none known | `up-reset-my-layout` | done |
| FragmentAudit | `fragment-audit` | `fragment-audit.spec.ts` | none known | none | S (103) |
| DynamicRespondrSkin | `dynamic-respondr-skin` | `dynamic-skin.spec.ts`, `custom-skin.spec.ts` | colors in a compiled skin (broken today) | none | M (235, 651) |
| Directory | `directory` | `directory.spec.ts` | the search portlet's use of it | none | S (277, 204) |
| PopularPortlets | `popular-portlets` | `popular-portlets.spec.ts` | none known | `up-popular-portlets` | done |
| Login | `login` | `uportal-auth.spec.ts`, `forgot-password.spec.ts` | the choice of a profile, the user name that stays after a refusal | none | S (104) |
| JspInvoker | `login-launcher`, `logout-launcher`, `personalization-gallery`, `portal-greeting`, `sitemap`, `tenant-portal-administration` | `per-role-pages.spec.ts` checks some of the pages | the gallery's actions, the tenant administrator's links | none | M (610, 165) |
| ForgotPassword | `forgot-password` | `forgot-password.spec.ts` | none known | none | S (114) |
| Translator | `translator` | `translator.spec.ts` | a saved translation (broken today) | none | M (179, 535) |
| GoogleAnalytics | `google-analytics-config` | render only | the config form, what each page then sends | none | M (441, 256) |
| backgroundPreference | `background-preference` | `background-preference.spec.ts` | none known | `up-background-preference` | done |
| TenantManager | `tenant-manager` | `tenant-manager.spec.ts`, and `tenant-manager-changes.red.spec.ts`, which normal runs leave out | the action that mails the tenant's administrator | none | M (398, 434) |
| SessionTimeout | `session-timeout` | `session-timeout.spec.ts` | none known | `up-session-timeout` | done |
| Soffit Connector | not published | none in the quickstart | a page from a soffit server | none | M (no JSP) |

`up-search` is the eighth component. The `search` portlet isn't in `portlet.xml` any more, and
`search-launcher` is published as a `WebComponent` channel.

For a portlet with a spec of this branch, "none known" means that I compared the spec with the code.
I read the spec of Login against its form too. For the portlets that a component has replaced, I read
only the titles of the tests.

## The 26 flows

| Flow | Used by | Spec today | Missing paths | Size |
| --- | --- | --- | --- | --- |
| attribute-swapper | AttributeSwapperPortlet | `attribute-swapper.spec.ts` | none known | S |
| cache-manager | CacheManager | `cache-manager.spec.ts` | flush all | M |
| edit-account | user-manager | create, edit, name taken, passwords that differ, cancel | custom attributes | M |
| edit-group | groups-manager, and itself | create, add a member, remove | cancel, permissions | L |
| edit-permission | permissions-administration, user-manager, edit-group | grant, deny, inherit | breadcrumbs | M |
| edit-portlet | portlet-manager | register, edit, cancel, config mode, form errors, maintenance | publishing dates, a second functional name | L |
| entity-selector | groups-manager, edit-group, edit-permission, edit-portlet | `entity-picker.spec.ts`, and the specs of the four tools | custom groups | M |
| exit-fragment-administration | ExitFragmentAdministration | `fragment-administration.spec.ts` | none known | S |
| forgot-password | ForgotPassword, local-login, reset-password | `forgot-password.spec.ts` | none known | S |
| fragment-administration | FragmentAdministration | `fragment-administration.spec.ts` | none known | S |
| fragment-audit | FragmentAudit | `fragment-audit.spec.ts` | none known | S |
| groups-manager | GroupsAdministration | create and remove | start with a search, cancel | M |
| local-login | Login | covered | the choice of a profile | S |
| locale-selector | UserLocale, replaced | `user-locale.spec.ts` | none known | drop |
| permissions-administration | PermissionsAdministration | browse, add, delete, look up | cancel | L |
| person-lookup | attribute-swapper, user-manager | search by any and by one attribute, no result, cancel | none known | M |
| portal-administration | PortalAdministration | none | all | S |
| portlet-manager | PortletAdministration | list, filter, remove, cancel the removal | none known | M |
| reset-my-layout | ResetMyLayout, replaced | `reset-my-layout.spec.ts` | none known | drop |
| reset-password | local-login | covered | none known | M |
| reset-user-layout | reset-my-layout, user-manager | `user-details.spec.ts`, and through Reset My Layout | none known | S |
| self-edit-account | SelfEditAccount, replaced | `self-edit-account.spec.ts` | none known | drop |
| snooper | Snooper | `snooper.spec.ts` | none known | S |
| toggle-resources-aggregation | ToggleResourcesAggregation | none | another session has it | S |
| update-password | none: no portlet maps a flow id to it | none | not reachable | drop |
| user-manager | UserAdministration | find, create, edit, remove, permissions, become the user, reset the layout | none known | L |

`edit-permission`, `entity-selector` and `person-lookup` are used by several tools, so build their
pages once, before the four large tools that need them (Groups, Permissions, Portlet and User
Administration).

## The new specs

Each spec has a page object in `tests/ux/admin/pages` with every selector a rewrite may have to
change. The specs themselves name roles, labels and texts only. Each test imports its own account
with `importLocalAccount()`, and `grantPortlet()` lets that account open an administration tool
without joining Portal Administrators.

The faults below were seeded in the deployed JSPs of a local portal, one at a time, and reverted.
Each made the spec fail at the line in the last column.

| Spec | What it covers | Seeded fault | Failure |
| --- | --- | --- | --- |
| `fragment-administration.spec.ts` | the list by permission, sign-in as the owner, Exit, an unlisted owner, no choice | every fragment sends `all-lo` as its owner | the banner with `tenant-admin-lo` is missing |
| the same | | Exit sends another event | the user isn't signed in as before |
| `fragment-audit.spec.ts` | owner, precedence, audience, portlets, order, a user who isn't an administrator | the owner shows the precedence | `Owner: academics-lo` is missing |
| `attribute-swapper.spec.ts` | stored and current values, update, reset, copy, cancelled search | the copied value is replaced by a fixed one | `Other Department` expected, `wrong` received |
| the same | | Reset sends the update event | `Stored Department` expected, `Tried Department` received |
| `sql-query.spec.ts` | rows, a filter, an expression, a failing query, the cache, the config form | the page leaves out the first row | `admin` is missing |
| the same | | Save has another name | the stored query is the old one |
| `directory.spec.ts` | attributes and their links, part of a name, no result | every attribute is labelled Title | the Department row is missing |
| `tenant-manager-changes.red.spec.ts` | add, change, remove, the questions before a change | the list shows the contact's address in place of the user name | the link with the user name is missing |
| `tenant-manager.spec.ts` | missing fields, what was entered stays | the form drops the name after an error | `abc` expected, an empty field received |
| `translator.spec.ts` | languages, portlets, a portlet's texts, a translation and a message that aren't saved | the languages show their codes | `English` is missing |
| `snooper.spec.ts` | the request, its headers, the languages | the method shows the protocol | `GET` expected, `HTTP/1.1` received |
| `portlet-marketplace.spec.ts` | list, categories, search, details, link, add to a tab, favorite, a portlet the user may not see, a rating that isn't saved | every Details link opens Calendar | `Bookmarks` expected, `Calendar` received |
| `statistics.spec.ts` | list of reports, CSV tables, today's sign-ins, reports and chart data that fail | the list leaves out the first report | `Concurrent Users` is missing |
| `portal-activity.spec.ts` | counts for guests, hide and show, without searches | today's total shows `-` | a number expected |
| the same | | the counts of the groups are left out | no group within three minutes |
| `dynamic-skin.spec.ts` | the settings, save, cancel, the form shown twice, no style sheet with compiled colors | the checkbox sends `no` | `true` expected, `no` stored |
| the same | | colors 2 to 6 aren't in the form | `#222222` expected, an empty value stored |
| `user-details.spec.ts` | a search without a result, attributes, groups, permissions, become the user, reset the layout, passwords that differ | Reset Layout sends the cancel event | the message that the layout was reset is missing |
| the same | | the first profile sends the cancel event | "You are swapped as" is missing |
| `portlet-editing.spec.ts` | edit, cancel, missing title, maintenance and back, own configuration, cancel a removal | every state sends PUBLISHED | `MAINTENANCE` expected, `PUBLISHED` shown |
| `permissions-lookup.spec.ts` | deny, take back, grant on a group and on a portlet, ask what someone may do | every decision sends GRANT | `DENY` expected, `GRANT` received |
| `cache-manager.spec.ts` | SQL rows kept and emptied, cancel, hits and misses that go up, the question before all caches | Cancel empties the cache | the second account appears too early |
| the same | | the hits, or the misses, always show 0 | more than 0 expected |
| `entity-picker.spec.ts` | add, take out, browse, search, Save, Back and Cancel in the shared picker | Cancel sends the save event | the group `Staff` is stored |

Each assertion about broken behavior in the new specs has a message from `defect()` in
`tests/ux/utils/known-defect.ts`. It gives the "Area" of a row in the last table of this note, and says
what the test has to expect once the defect is fixed.

Specs that need any portlet publish one of the Simple Content Portlet, which the rewrite keeps.

`forgot-password.spec.ts` existed, and it now also covers an account without an email address and a
blank name.

## Runs

* Local, on HSQLDB with uPortal `29f02cbbf` built from source, Chromium revision 1243 (Playwright
  1.64.0 asks for 1248) and about 12 GB of memory available. The specs of `tests/ux/admin`, the new
  ones in `tests/ux/portlets`, and the two password specs passed three times in a row on a new
  database, with two workers and without retries (91 tests each).
* The same specs on a portal with the fixes of `fix/admin-portlet-regressions`: only the seven tests
  about the fixed defects failed. Each said what to expect instead.
* `npm run lint` passes.
* Integration run 51234585695, started by hand on `cbe34d18e`. The harness, the copy from
  MariaDB, the query budgets, the cluster and the CAS job passed. Playwright on HSQLDB and on
  PostgreSQL 18 passed 591 tests each. One test failed in both, "adds a portlet to the user's page and
  to the favorites": the page also showed a related portlet called Welcome. `fa627b997` fixes it.
* `tenant-manager-changes.red.spec.ts` passed alone, before the last reset of the local database. No CI
  run covers it.

## Defects in today's portlets

* Fragment Administration: "Go" without a choice sends `NONE` as the owner's name. An administrator
  who may impersonate everyone is then signed in as a user called NONE, whom the portal creates. A
  user with limited permissions gets the portal's error, and the spec records that.
* Tenant Manager: no tenant can be added in the quickstart. The templates refer to the group "Respondr
  Theme Users" and the portlet `weather`, which the quickstart data lacks. The import then aborts and
  leaves about 35 entities behind, and the tenant isn't in the list. The spec imports both first.
* Tenant Manager: removing a tenant leaves its fragments, layouts and groups behind, because the
  portal has no `IDataDeleter` for those types. The report lists them. A spec that adds tenants
  can't share a portal with other specs, so that part is a `*.red.spec.ts` file, which normal runs
  leave out. Run it with `RUN_RED_SPECS=1` against a portal of your own.
* Directory: the label says "* supported", but a search with `*` finds nobody.
* SQL Query: the labels of the config form aren't tied to its fields. The page object finds the
  fields by their `name`.
* Translator: it can't save anything. `modern-translator.js` reads `form.action`, and each form has a
  hidden field called `action`. The browser returns that field in place of the address. The script
  then posts to `[object HTMLInputElement]`, gets HTTP 400. The page doesn't show the error. `getAttribute("action")`
  would fix the address. I didn't check whether the server then accepts the form, which the script
  sends as `multipart/form-data`.
* Translator: the original title isn't shown above the translated one. The script fills only the
  first of two elements with the same class.
* Portlet Marketplace: no rating can be saved. `entry.jsp` calls jQuery's `modal()`, which Bootstrap 5
  no longer adds, and the script stops there with `$(...).modal is not a function`. The Submit button
  then loads the list with the rating in the address.
* Portlet Marketplace: "Search Portlets" searches the categories only. `view.jsp` chains the search
  to `column(3)`, and DataTables applies it to that column.
* Statistics: no report can be opened. `reportGraph.jsp:76` uses `commandName` on `form:form`, which
  Spring 5 removed. With `modelAttribute` in the deployed file, the form of Login Totals appeared.
* Statistics: the data for the charts fails with HTTP 503 ("Java 8 date/time type
  `java.time.LocalDate` not supported by default"), since the move to `java.time`. The CSV and HTML
  tables of the same data work.
* Dynamic Respondr Skin: with "Dynamic Skins" on, the page loses the skin's style sheet. The portlet
  compiles LESS, and `defaultSkin` is a SCSS file now. The log says that `defaultSkin.less` doesn't
  exist. On the portal's own skin portlet that would affect every page. `playwrightSkin`, which is
  still LESS, didn't compile either. I didn't look into why.
* Dynamic Respondr Skin: the config form is on the page twice, because the portlet also writes it
  into the page's head. The colors are always visible, because Bootstrap 5 has no class `hidden`.
* User Administration: saving the empty form of a new user stores a local account whose user name is
  blank, and then shows the portal's error (`NullPointerException`). The next empty form gets
  "Username is already in use". No spec saves the empty form, because the account would stay.
* User Administration: an IMPERSONATE grant on a user, imported as XML, didn't appear in the tab
  "Permissions on" that user. I didn't look into why.
* Permissions Manager: "Show me" without a choice does nothing. The script looks for the place of its
  message inside the form, and the place is below the form.
* Permissions Manager: the answer to "Does ... have ...?" lists every permission of the person. Its
  heading gives the one that was asked for.
* Permissions Manager and its API: a group that a permission is for can appear as its key, such as
  `local.35`, in place of its name. `EntityTargetProviderImpl` tries its entity types in the order of a
  `HashSet` of enum values, which can differ with each start of the portal. When people come first, a
  group's key is taken for a user. I saw it after one start, for every such request. The specs passed
  after the earlier ones.
* Portlet Administration: changing the functional name to the one of another portlet gave no error
  of its own in the form, next to the errors for the title and the name. I didn't save such a form
  without the other errors.
* Entity picker: it takes several groups where one is asked for. "Nothing Selected" stays above them.
  "Next" without a choice shows the portal's error (`IndexOutOfBoundsException`). A click on a stored
  choice doesn't take it out, although a click on a new one does.
* Portlet Administration: another category for a published portlet isn't stored. The form shows the
  new one, and after Save the definition and the picker have the old one. Changed groups are stored. I
  didn't look into why.

* Import/Export API: `DELETE api/entity/portlet-definition/<fname>` answers 500 for a portlet that has
  a rating, because the table `UP_PORTLET_RATING` still refers to it. Portlet Administration
  deletes the ratings first, so the Marketplace spec removes its portlet there.

## Paths without a spec

* Permissions of a group, and starting Groups Manager with a search.
* The breadcrumbs in the form that edits a permission, and custom groups in the picker.
* Dates of automatic publishing and expiry, and the custom maintenance message.
* The charts of Statistics and SQL Query, which load Google's library, and the list of searches in
  Portal Activity.
* The mail that a new tenant's administrator gets.
* Portal Administration, IFrame, Image, Error, Google Analytics, the pages of JspInvoker and the
  Soffit Connector. They weren't in the brief. The first four are small.
* A rating and a translation that are saved, since neither works today.

## Proposed LOG rows (MOD-I?)

| Row | Area | Issue | Proposed status |
| --- | --- | --- | --- |
| MOD-I? | Statistics | No report opens, because `reportGraph.jsp` uses `commandName`, which Spring 5 removed. The chart data fails too, because its JSON has `java.time` dates. | Open. Both are regressions of the 6.0 upgrades. |
| MOD-I? | Skins | With "Dynamic Skins" on, the page doesn't load the skin's style sheet, because `defaultSkin` is SCSS and the portlet compiles LESS. | Open. Decide whether 6.0 keeps the feature. |
| MOD-I? | Translator | It can't save a translation, because the script posts to `[object HTMLInputElement]`. | Open |
| MOD-I? | Marketplace | It can't save a rating, because the script stops at Bootstrap's old `modal()`. The search looks at categories only. | Open |
| MOD-I? | Tenants | The quickstart lacks a group and a portlet that the tenant templates refer to, and adding a tenant aborts. Removing one leaves fragments and groups behind. | Open |
| MOD-I? | User Administration | The empty form of a new user stores an account with a blank name. | Open |
| MOD-I? | Fragment Administration | "Go" without a choice signs an administrator in as a new user called NONE. | Open |
| MOD-I? | Permissions, Directory | "Show me" without a choice does nothing, and its answer isn't filtered. After some starts of the portal, a group appears as its key. A search with `*` finds nobody. | Open |
| MOD-I? | Entity picker | It takes several groups where one is asked for, fails without a choice, and doesn't let a stored choice be clicked out. | Open. For `feat/admin-shared-pickers`. |
| MOD-I? | Portlet Administration | Another category for a published portlet isn't stored. | Open |
| MOD-I? | Import/Export API | A portlet with a rating can't be deleted, and the answer is 500. `deleteData()` in `PortletDefinitionImporterExporter` doesn't delete the ratings, although `removePortletDefinition()` in the same class does. | Open |
