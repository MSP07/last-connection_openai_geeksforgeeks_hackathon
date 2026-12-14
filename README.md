# Last Connection

Last Connection shows whether a timetable edit would strand someone making the final transfer of the night. It compares the current and proposed departures against an arrival time and a walk between platforms.

## Run the offline release

1. Download or clone this branch and extract the entire folder.
2. Open `present.html` in Chrome or Edge for the interactive railway presentation. Use `index.html` to work directly with the timetable. Both run without dependencies or a server.
3. Leave the starting values in place. The Red Line arrives at `25:33` and the assumed four-minute walk makes the passenger ready at `25:37`. The historical Orange Line departure at `25:40` is reachable with three minutes to spare. The simulated `25:35` departure misses the transfer by two minutes.
4. Change the proposed departure to `25:37` and see the transfer restored at the exact cutoff. Try a second proposed departure or a longer walk to compare alternatives.

## Verify and develop

Run `npm test` with Node.js 22 or newer. Tests cover the transfer cutoff, a later reachable departure, service-day filtering, after-midnight times, and the offline walkthrough. The offline tests use only Node.js built-ins. GitHub Actions reruns the checks on pushes and pull requests.

The optional Next.js presentation uses `npm install` and `npm run dev`. Run `npm run build` to produce a static export. The Next.js presentation links to the same calculator logic in `public/`.

## Data and scope

The historical values come from the [MBTA static GTFS feed](https://cdn.mbta.com/MBTA_GTFS.zip) for service day 2026-11-20 at Downtown Crossing. Red Line trip 81003011 arrives at stop 70077 at `25:33`. Orange Line trip 77822137 leaves stop 70021 toward Oak Grove at `25:40`. The retrieved snapshot SHA-256 was `10b653ec53ade63049ec8606451edc4a864c2216a8e3f76fc5c59d907909faf2`. The public download is updated periodically.

Time is measured from the service day. For example, `25:33` is 1:33 a.m. the following calendar day. The four-minute walk is an adjustable planning assumption. The proposed departure is simulated. The prototype evaluates one interchange and one direction using the departures supplied in the demo.

## Project history

See the [implementation pull request](https://github.com/MSP07/last-connection_openai_geeksforgeeks_hackathon/pull/2), [architecture diagram](docs/architecture.svg), and [Codex instructions](AGENTS.md). The project began with a README-only scaffold on 28 November 2026. The implementation and verification history are on this branch.
