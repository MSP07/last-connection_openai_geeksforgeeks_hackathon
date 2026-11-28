# Last Connection

Detect lost last transfers between two scheduled services.

## Run

Open `index.html` locally in Chrome or Edge. Run `node --test` with Node 22 or newer. The demo requires no package installation.

## Try it

Edit the outgoing departures or the transfer time. A nonnegative margin makes a departure reachable. A connection is lost only when at least one old departure was reachable and every proposed departure is too early. Times after midnight use the previous service day's 24-hour-plus notation. The four-minute platform change is a planning assumption.

## Workshop history

This is a new prototype. The main branch contains the starting scaffold. The open implementation PR contains the runnable app. The baseline test checks the scaffold, then behavior tests describe the new capability. See [architecture](docs/architecture.svg).


## Schedule evidence

The initial app values use the MBTA static GTFS snapshot for service day 2026-11-20 at Downtown Crossing. Red trip 81003011 arrives at stop 70077 at 25:33. Orange trip 77822137 departs stop 70021 toward Oak Grove at 25:40. Times are relative to the service day. The four-minute change is a user-adjustable assumption. A proposed departure of 25:35 is simulated. Move it to 25:37 to restore feasibility with zero margin.

Source: https://cdn.mbta.com/MBTA_GTFS.zip  
Snapshot SHA-256: 10b653ec53ade63049ec8606451edc4a864c2216a8e3f76fc5c59d907909faf2  
The source URL rotates. These values describe the cited snapshot, not live operations. The prototype evaluates one interchange and direction, with departures supplied by the user.

## Next.js interactive presentation

Run npm install, then npm run dev and open the local address printed by Next.js. The presentation links to the full workspace. Run npm run build to create a standalone static site for a web server.
