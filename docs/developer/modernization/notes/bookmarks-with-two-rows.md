# Bookmarks fail at every view after two first views at once

Branch `fix/bookmarks-with-two-rows` in uPortal-start, from `staging/landing-39` at `d269c49067`. uPortal
is unchanged.

## Cause

BookmarksPortlet 1.3.1 stores a row in `BOOKMARK_PREFS` at a user's first view. It reads the row, and
inserts one if there is none. No lock or unique key guards this, so when a user's first two views run in
parallel, each inserts a row. After that, `HibernatePreferencesStore.getPreferences` fails at every view with "query did not return
a unique result: 2", and the user sees "An error occurred loading this content".

`HibernateBookmarkStore` reads `BOOKMARK_STORE` the same way. There, the row is inserted when a user adds the
first bookmark or folder, after a delete of any row that the user has. That can store a second row too. This
is from reading the code, not from a test, and this branch leaves that class as it is.

uPortal 5.17.9 has the fault too. With 15 new users for each line, on HSQLDB:

| First pages in parallel | Users with more than one row |
| --- | --- |
| 2 tabs of one session | 10 |
| 2 sessions | 15 |
| 3 tabs | 14 |
| 5 tabs | 10 |

## Fix

`overlays/BookmarksPortlet/src/main/java` has a copy of `HibernatePreferencesStore` that reads the oldest row.
It replaces the class of the portlet's WAR. A second row can still be stored, but the portlet works with it.
So it also works again for the users who have two rows already.

The build fails when `bookmarksPortletVersion` isn't the version of the copy. Then compare it with the new
version, or delete it if the portlet has the fix.

A unique key isn't enough. The name in the rows is null by default, and HSQLDB accepts two such rows. A key
on a generated column works there, but one of the two first views then fails once.

## Rows that are there already

The fix works without a change to the database. To remove the extra rows all the same, make a backup and run
this statement. It keeps the row that the portlet reads.

```sql
DELETE FROM BOOKMARK_PREFS WHERE PREF_ID NOT IN (
    SELECT K FROM (SELECT MIN(PREF_ID) K FROM BOOKMARK_PREFS GROUP BY OWNER, NAME) X);
```

It was tried on HSQLDB only. Don't do the same with `BOOKMARK_STORE`: the extra rows there can have bookmarks.

## Tests

`tests/ux/portlets/bookmarks.spec.ts`, "works after a new user's first two views at once". On uPortal 6.0
(`15839562c`, Tomcat 10.1, HSQLDB) it passes, and each of its users had two rows. With the portlet's own
class it fails in the first round.

## Proposed LOG row

| Id | Finding |
| --- | --- |
| MOD-I? | Bookmarks failed at every view for a user whose first two pages had loaded in parallel, in 5.17.9 too. **Fixed** with a patched class in the BookmarksPortlet overlay. The portlet itself still has the fault. |
