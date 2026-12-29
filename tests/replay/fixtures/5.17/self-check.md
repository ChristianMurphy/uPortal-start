## HTTP replay against uPortal 5.17.9 on uPortal-start master: no unexplained differences

* Requests: 2279 (1285 crawl, 994 from the Playwright suite), roles: guest, student, staff, faculty, admin
* Compared with the recording: 2279; unexplained differences in 0 exchanges; intended differences applied: 0
* Security matrix: 259 routes x 5 roles; changed cells: 0 (0 unexplained)
* Logins and header snapshot: 0 changes (0 unexplained)

The run also had requests that are no longer in the recording: those with an expected answer (`expect` in
`routes.json`) and those that change data. The counts above leave them out.
