# Last Connection

Open `present.html` for the interactive presentation or `index.html` for the offline calculator. Run `npm test` from the repository root with Node.js 22 or newer. The offline checks require no installed packages.

Keep schedule calculations in `core.js`, ZIP and feed processing in `gtfs.js`, and browser wiring in `app.js` and `gtfs-ui.js`. Keep their copies in `public/` byte-for-byte in sync and mirror `index.html` to `public/workspace.html`. Preserve 24-hour-plus GTFS times and seconds. Keep historical schedules, synthetic fixtures, planning assumptions, and simulated edits clearly labeled.

Use public historical schedules or synthetic test data. Keep imported feeds in the browser and keep private data out of the repository. Check the original MBTA scenario, the sample feed, and an actual GTFS ZIP. Leave the workshop pull request and `contest-v1` tag intact.
