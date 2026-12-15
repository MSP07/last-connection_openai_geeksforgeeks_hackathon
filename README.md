# Last Connection

Last Connection shows whether a timetable edit would strand someone making the final transfer of the night. It compares the current and proposed departures against an arrival time and a walk between platforms.

V2 can read a static GTFS ZIP locally in the browser. Use the station picker and service date to compare a different pair of route directions. The original scenario is still the default. See the [v1 and v2 report](docs/v1-v2-report.md).

## Run the offline release

1. Download or clone this branch and extract the entire folder.
2. Open `present.html` in Chrome or Edge for the interactive railway presentation. Use `index.html` to work directly with the timetable. Both run without dependencies or a server.
3. Leave the starting values in place. The Red Line arrives at `25:33` and the assumed four-minute walk makes the passenger ready at `25:37`. The historical Orange Line departure at `25:40` is reachable with three minutes to spare. The simulated `25:35` departure misses the transfer by two minutes.
4. Change the proposed departure to `25:37` and see the transfer restored at the exact cutoff. Try a second proposed departure or a longer walk to compare alternatives.

## Import a static GTFS feed

1. Choose **Load sample feed** or choose your own GTFS ZIP in the calculator. Use a current Chrome or Edge browser for ZIP import.
2. Search for a station or stop, select a service date, then choose an arrival route and a departure route.
3. Set the platform walk in the calculator. Choose **Load selected transfer** to populate the scheduled baseline with the latest arrival that can make the last departure. If the walk makes every option impossible, the latest arrival is loaded for inspection.
4. Edit **Proposed departures** or choose **Move last departure 5 minutes earlier**. Use **Reset MBTA example** to restore the default inputs.

Files stay in the browser. V2 supports stored and deflated single-part ZIPs up to 96 MiB and individual GTFS tables up to 160 MiB. It supports scheduled times, grouped platforms, calendar exceptions and second-level precision. It omits frequency-based trips and nonregular pickups and drop-offs. The calculator uses your platform walk and does not apply `transfers.txt` rules or realtime updates.

## Verify and develop

Run `npm test` with Node.js 22 LTS or newer. Tests cover the original example, GTFS ZIP parsing, station grouping, dated service, exact transfer cutoffs and the offline walkthrough. The offline tests use only Node.js built-ins. GitHub Actions reruns the checks on pushes and pull requests.

The optional Next.js presentation uses `npm ci` and `npm run dev`. Run `npm run build` to produce a static export. The presentation is at `/`, and `/workspace.html` has the same calculator and GTFS controls as the offline entry point.

## Data and scope

The historical values come from the [MBTA static GTFS feed](https://cdn.mbta.com/MBTA_GTFS.zip) for service day 2026-11-20 at Downtown Crossing. Red Line trip 81003011 arrives at stop 70077 at `25:33`. Orange Line trip 77822137 leaves stop 70021 toward Oak Grove at `25:40`. The retrieved snapshot SHA-256 was `10b653ec53ade63049ec8606451edc4a864c2216a8e3f76fc5c59d907909faf2`. The public download is updated periodically.

Time is measured from the service day. For example, `25:33` is 1:33 a.m. the following calendar day. The four-minute walk is an adjustable planning assumption. The proposed departure is simulated. The prototype evaluates one interchange and one direction using the departures supplied in the demo.

## Project history

See the [implementation pull request](https://github.com/MSP07/last-connection_openai_geeksforgeeks_hackathon/pull/2), [architecture diagram](docs/architecture.svg), and [Codex instructions](AGENTS.md). The project began with a README-only scaffold on 28 November 2026. The implementation and verification history are on this branch.
