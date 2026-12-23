# Handoff: admin-portlet-specs (specs of the built-in portlets before their rewrite)

The branch is `test/admin-portlet-specs`, in uPortal-start only. ADR 0012 in uPortal replaces
uPortal's built-in portlets with server-rendered pages and web components. This branch lists what
the Playwright specs cover today and adds the specs that are missing.

Read from uPortal `29f02cbbf` and uPortal-start `835cb4c54`.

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
| AttributeSwapperPortlet | `AttributeSwapper` | render only | change an attribute, reset, copy from another person, cancel the lookup | none | S (101 and the lookup) |
| ExitFragmentAdministration | `fragment-admin-exit` | render only | shows the owner's name, Exit returns to the administrator | none | S (35) |
| Favorites | `favorites` | `favorites.spec.ts` | none known | `up-favorites` | done |
| WebComponent | many fnames | `web-component-channel.spec.ts` | none known | is the channel type | keep |
| PortletMarketplace | `portletmarketplace` | render only | search, categories, details, rating and review, link, favorite, add to a tab | none | L (1777, 619) |
| FragmentAdministration | `fragment-admin` | render only | list of fragments, choose one, choose none, a user without the permission | none | S (51) |
| ImportExportPortlet | `ImportExportPortlet` | `import-export.spec.ts` | other entity types, a file that can't be imported | none | M (405, 148) |
| IFrame | `uportal-home-page` | render only | the frame's address and its attributes | none | S (32, 149) |
| Image | `admin-feature` and 5 more | render only | the image, its link and its captions | none | S (32, 86) |
| Error | `error` | render only | the user's view and the administrator's view with the stack trace | none | S (198) |
| GroupsAdministration | `groupsmanager` | `groups-manager.spec.ts` | permissions of a group, cancel, search from the first page | none | L (647 and the selector) |
| PortletAdministration | `portlet-admin` | `portlet-manager.spec.ts` | edit, lifecycle states, cancel, form errors, the type's own config mode, permissions, filters | none | L (1968, 2708) |
| PortalAdministration | `portal-administration` | render only | the links to the tools, the skin link | none | S (114) |
| PermissionsAdministration | `permissionsmanager` | `permissions-manager.spec.ts` | look up who has what, deny and inherit, cancel, group and portlet targets | none | L (1281) |
| SqlQuery | not published | none | results, cache, config mode, both charts | none | M (500, 379) |
| Statistics | `statistics` | render only | list of reports, each report's form, its data and its downloads | none | L (611, 2614) |
| PortalActivity | `portal-activity` | render only | the counts for each period, the popular searches | none | M (120, 406) |
| Snooper | `snooper` | render only | the request, the locales | none | S (179) |
| UserLocale | `user-locales-selector` | `user-locale.spec.ts`, `user-locale-component.spec.ts` | none known | `up-user-locale` | done |
| ToggleResourcesAggregation | `toggle-resources-aggregation` | render only | another session has it | none | S (62) |
| CacheManager | `cache-manager` | `user-administration.spec.ts` empties one cache with it | statistics, cancel, empty every cache | none | M (290) |
| UserAdministration | `user-administration` | `user-administration.spec.ts` | permissions of a user, become the user, reset the layout, cancel, form errors, a search without a result | none | L (595, and edit-account 284) |
| SelfEditAccount | `passwordmgr` | `self-edit-account.spec.ts`, `self-edit-account-component.spec.ts` | none known | `up-self-edit-account` | done |
| ResetMyLayout | `reset-my-layout` | `reset-my-layout.spec.ts` | none known | `up-reset-my-layout` | done |
| FragmentAudit | `fragment-audit` | render only | each fragment with its owner, precedence, audience and portlets | none | S (103) |
| DynamicRespondrSkin | `dynamic-respondr-skin` | `custom-skin.spec.ts` checks the skin of a page | the config form: enable, choose a skin, colors, cancel | none | M (235, 651) |
| Directory | `directory` | render only | search, no result, the maximum, the search portlet's use of it | none | S (277, 204) |
| PopularPortlets | `popular-portlets` | `popular-portlets.spec.ts` | none known | `up-popular-portlets` | done |
| Login | `login` | `uportal-auth.spec.ts`, `forgot-password.spec.ts` | none known | none | S (104) |
| JspInvoker | `login-launcher`, `logout-launcher`, `personalization-gallery`, `portal-greeting`, `sitemap`, `tenant-portal-administration` | `per-role-pages.spec.ts` checks some of the pages | the gallery's actions, the tenant administrator's links | none | M (610, 165) |
| ForgotPassword | `forgot-password` | `forgot-password.spec.ts` | an account without an email address, a blank name | none | S (114) |
| Translator | `translator` | render only | translate a portlet's texts, translate a message | none | M (179, 535) |
| GoogleAnalytics | `google-analytics-config` | render only | the config form, what each page then sends | none | M (441, 256) |
| backgroundPreference | `background-preference` | `background-preference.spec.ts` | none known | `up-background-preference` | done |
| TenantManager | `tenant-manager` | render only | add, form errors, details, update, a listener's action, remove | none | M (398, 434) |
| SessionTimeout | `session-timeout` | `session-timeout.spec.ts` | none known | `up-session-timeout` | done |
| Soffit Connector | not published | none in the quickstart | a page from a soffit server | none | M (no JSP) |

`up-search` is the eighth component. The `search` portlet isn't in `portlet.xml` any more, and
`search-launcher` is published as a `WebComponent` channel.

"None known" means that I read the test names, not that I compared each spec with the code.

## The 26 flows

| Flow | Used by | Spec today | Missing paths | Size |
| --- | --- | --- | --- | --- |
| attribute-swapper | AttributeSwapperPortlet | none | all | S |
| cache-manager | CacheManager | confirms the flush of one cache | statistics, cancel, flush all | M |
| edit-account | user-manager | create, edit, name taken | cancel, passwords that differ, blank fields | M |
| edit-group | groups-manager, and itself | create, add a member, remove | cancel, permissions | L |
| edit-permission | permissions-administration, user-manager, edit-group | grant | deny, inherit, group and portlet targets, breadcrumbs | M |
| edit-portlet | portlet-manager | register | edit, cancel, config mode, lifecycle dates, form errors | L |
| entity-selector | groups-manager, edit-group, edit-permission, edit-portlet | search, browse, add | remove from the selection, back, cancel | M |
| exit-fragment-administration | ExitFragmentAdministration | none | all | S |
| forgot-password | ForgotPassword, local-login, reset-password | covered | an account without an email address | S |
| fragment-administration | FragmentAdministration | none | all | S |
| fragment-audit | FragmentAudit | none | all | S |
| groups-manager | GroupsAdministration | create and remove | start with a search, cancel | M |
| local-login | Login | covered | none known | S |
| locale-selector | UserLocale, replaced | `user-locale.spec.ts` | none known | drop |
| permissions-administration | PermissionsAdministration | browse, add, delete | look up a principal, cancel | L |
| person-lookup | attribute-swapper, user-manager | search by any attribute | search by one attribute, no result, cancel | M |
| portal-administration | PortalAdministration | none | all | S |
| portlet-manager | PortletAdministration | list, filter, remove | cancel the removal | M |
| reset-my-layout | ResetMyLayout, replaced | `reset-my-layout.spec.ts` | none known | drop |
| reset-password | local-login | covered | none known | M |
| reset-user-layout | reset-my-layout, user-manager | through Reset My Layout | reset by an administrator, cancel | S |
| self-edit-account | SelfEditAccount, replaced | `self-edit-account.spec.ts` | none known | drop |
| snooper | Snooper | none | all | S |
| toggle-resources-aggregation | ToggleResourcesAggregation | none | another session has it | S |
| update-password | none: no portlet maps a flow id to it | none | not reachable | drop |
| user-manager | UserAdministration | find, create, edit, remove | permissions, become the user, reset the layout | L |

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
| `statistics.spec.ts` | list of reports, CSV tables, reports and chart data that fail | the list leaves out the first report | `Concurrent Users` is missing |
| `portal-activity.spec.ts` | counts for guests, hide and show, without searches | today's total shows `-` | a number expected |
| `dynamic-skin.spec.ts` | the settings, save, cancel, the form shown twice, no style sheet with dynamic skins on | the checkbox sends `no` | `true` expected, `no` stored |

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
* Dynamic Respondr Skin: with dynamic skins on, the page loses the skin's style sheet. The portlet
  compiles LESS, and `defaultSkin` is a SCSS file now. The log says that `defaultSkin.less` doesn't
  exist. On the portal's own skin portlet that would affect every page. `playwrightSkin`, which is
  still LESS, didn't compile either. I didn't look into why.
* Dynamic Respondr Skin: the config form is on the page twice, because the portlet also writes it
  into the page's head. The colors are always visible, because Bootstrap 5 has no class `hidden`.
