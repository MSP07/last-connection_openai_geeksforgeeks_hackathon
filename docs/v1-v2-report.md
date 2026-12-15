# Last Connection v1 and v2

## Decision

Use v1 for the submitted contest entry. Its evidence pack and runnable release let judges verify the same fixed demonstration. Use v2 when you want to evaluate another station or service date from a static GTFS feed.

## What changed

| Area | v1 | v2 |
| --- | --- | --- |
| Schedule input | A prefilled MBTA scenario and editable times | Same starting scenario and inputs, plus local GTFS ZIP import and a two-station synthetic sample |
| Where it works | One manually configured transfer at a time | Search and choose a station or stop, then select the service date and arrival and departure route directions |
| Calendar | Uses the example's service date | Uses weekly service and dated additions or removals, including feeds that publish dates alone |
| Transfer selection | Enter an arrival and candidate departures | Uses the latest arrival that can reach the last scheduled departure with the chosen walk. If no arrival qualifies, shows the latest arrival for inspection |
| Time precision | Minutes and service times beyond midnight | Seconds, with service times beyond midnight preserved |
| Simulation | Edit proposed departures | Same editing controls, plus a button to move the last departure five minutes earlier and a reset for the original example |
| Entry points | Offline presentation and calculator, plus Next.js presentation and workspace | Same four entry points |
| Automated coverage | 7 tests | 16 tests, including ZIP import, calendar exceptions, grouped platforms, exact second cutoffs, and the sample-to-simulation flow |

## Real-feed verification

I imported the same **19.26 MB MBTA static GTFS snapshot** used to establish the v1 example. It contains **7,109 stations and standalone stops**. With the service date set to **20 November 2026**, v2 found **4 route directions at Downtown Crossing**, **10 at Park Street**, and **26 at South Station**.

| Downtown Crossing | v1 preset | v2 imported |
| --- | --- | --- |
| Arrival, Red Line toward Broadway | 25:33 | 25:33 |
| Earliest departure with a four-minute walk | 25:37 | 25:37 |
| Scheduled Orange Line departure toward Oak Grove | 25:40, +3 min | 25:40, +3 min |
| Simulated five-minute advance | 25:35, -2 min, connection lost | 25:35, -2 min, connection lost |
| Departure moved back to the exact cutoff | 25:37, +0 min, connection available | 25:37, +0 min, connection available by the same comparison rule |

A local Node 24 run read the feed catalog in about **0.16 seconds**. The first selected station took about **1.74 seconds**, including decompression of the full stop-time table. The next two uncached station selections took about **1.45** and **1.40 seconds**. These are single-run timings on the development machine. The snapshot's SHA-256 is **10b653ec53ade63049ec8606451edc4a864c2216a8e3f76fc5c59d907909faf2**. The live feed URL rotates. [MBTA static GTFS download](https://cdn.mbta.com/MBTA_GTFS.zip)

## How to try v2

1. Extract the runnable release. Open **present.html** in Chrome or Edge and choose **Full workspace**. You can also open **index.html** directly.
2. Choose **Load sample feed**, then **Load selected transfer**. Compare the two synthetic stations using the station picker.
3. Choose **Move last departure 5 minutes earlier** and see whether the transfer is lost. Use **Reset MBTA example** to return to the original demonstration.
4. For a real feed, choose a static **GTFS ZIP**, find the station by name or ID, choose the service date and two route directions, and load the transfer. The file is processed in the browser.

## Scope and remaining limitations

V2 evaluates one interchange and one pair of route directions at a time. Transfer time is the user's platform-walk assumption. The prototype omits frequency-based trips and nonregular pickup and drop-off, and does not apply agency-specific transfer prohibitions or minimums from transfers.txt. It uses the selected service day's published timetable and treats after-midnight times as part of that service day. It does not evaluate realtime delays. Regular ZIP archives up to 96 MiB and GTFS tables up to 160 MiB are supported. [GTFS schedule reference](https://gtfs.org/documentation/schedule/reference/)

The repository test suite verifies the calculator and the sample UI workflow in a Node DOM harness. The real ZIP was also exercised through the importer. The in-app browser could not connect to the local server for an interactive smoke test.
