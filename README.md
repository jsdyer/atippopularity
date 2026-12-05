# ATIP Popularity Index

<!-- coolcode:guide -->
Compare the Port Hope tree plan with visa officer records. The calendars show 999 requests for the tree plan in one month, while the visa package drew requests over 26 months. Choose a number to explore that month or use the A and B buttons to compare another pair. The file counts copy requests and cannot identify unique readers or explain a spike.
<!-- /coolcode:guide -->

A browser-only search and ranking tool for the Treasury Board of Canada Secretariat's [ATI informal requests per summary](https://open.canada.ca/data/en/dataset/2916fad5-ebcc-4c86-b0f3-4f619b29f412/resource/e664cf3d-6cb7-4aaa-adfa-e459c2552e3e) dataset. Published at <https://coolcode.ca/atippopularity/> when GitHub Pages deployment succeeds.

Search titles, request references and institutions, select a period, see package counts and follow links to the government summary or the CoolCode ATIP Explorer. The reporting periods are the months when copies of completed records were requested. They are distinct from the dates those records were first released. The counts do not identify distinct requesters and only represent the informal-request channel covered by the published resource. Untabulated periods and packages are unavailable.

## Explore the rankings

The [illustrated comparison](https://coolcode.ca/atippopularity/request-patterns/) works without JavaScript. Its numbers stay tied to the October 7, 2026 source edition. The main explorer searches all published package identifiers, references, bilingual summaries and institution names. The first calendar starts with the first ranked match. The second starts with another match with the most positive months, breaking ties by total requests. Choose A or B on any result to replace a calendar, including results on later pages. Copy the current address to share the selection. Linked queries use the latest published data and can change as Treasury Board revises counts.

- **Most requested** sums counts in the selected months.
- **Most months with requests** counts months with a positive published figure. They need not be consecutive.
- **Biggest single month** uses the largest count for any one month. The first month at that high appears beside the count.
- **Latest reported month** sorts by the last row, which can include an explicit zero.
- The share calculation always takes the ten largest totals among the filtered matches, or all matches when fewer than ten qualify. A package with one request contributes to the single-request count only if its selected total equals one.
- A dash means no package count was tabulated. Months before or after the selected range are blank. A reported zero has its own outlined cell. Both calendars use the same fixed colour bands with exact counts printed. Opening a summary shows the full available history, including months outside the comparison.

## Build

```sh
python3 scripts/build.py
python3 -m http.server -d dist 8080
```

Use `python3 scripts/build.py --csv /path/to/ati-informal-requests-analytics.csv` to build from a saved official file. The importer groups one count per package identifier and month, removes exact count duplicates, validates results and creates compressed shards in `dist/data/`. The browser loads the published snapshot and searches in a Web Worker. No data entries are created if the upstream CSV cannot be fetched or validated.

Run `python3 -m unittest discover -s tests` and `node --test tests/*.test.mjs`. With a full build and Playwright for Python installed, run `python3 tests/browser.py` for phone, desktop, deep-link and no-script checks. Set `CHROMIUM` to a local browser executable if needed.

To reproduce the dated example from a saved copy of the December 4, 2026 published data folder, run `python3 scripts/capture_example.py /path/to/data` and compare the output with `web/examples.json`. That file contains the reviewed monthly values and archive totals used in the permanent guide. For a different example, change the identifiers and short editorial labels in the capture script, inspect the counts against the source, update the saved example, guide text, tests and linked facts together, and preserve the dated example if links still cite it. The everyday build keeps this example separate from the automatically updated rankings.

Push changes to web or build files on main for the standard Pages deployment. The builder publishes a sitemap with the canonical explorer and worked example. Verify both URLs and the selected record links after deployment.

GitHub Actions refreshes the source daily or on manual dispatch and publishes `dist/` to Pages. A failed build keeps the last successful published snapshot.

Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).

<!-- schedule-reliability -->
## Schedule reliability

Public GitHub repositories can have scheduled workflows disabled after 60 days of inactivity. A separate weekly [schedule guard](.github/workflows/schedule-guard.yml) calls GitHub's enable-workflow API for an explicit list of refresh workflows and itself. It can restore workflows disabled for inactivity, preserves manually disabled workflows, and runs independently of collection failures.

This is an interim mitigation, not a scheduling guarantee: GitHub does not document active-workflow renewal as a permanent exemption, and scheduled runs can be delayed or dropped. A scheduler on our own Linux server is the planned independent trigger. The guard does not collect data, create dummy commits, or change source/check timestamps; successful collection and published data freshness still need monitoring.
<!-- /schedule-reliability -->
