# FairRide LK

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Open source](https://img.shields.io/badge/open%20source-yes-brightgreen.svg)](https://github.com/HirushaSipsara/fairride-lk)
[![Built with Claude Code](https://img.shields.io/badge/built%20with-Claude%20Code-d97757.svg)](https://claude.com/claude-code)

> **About this project**
>
> **FairRide LK is my own idea:** a QR-based fair tuk-tuk fare meter for Sri Lanka. Tuk-tuk fares are
> often guessed or bargained, and tourists and locals regularly overpay. With FairRide LK the passenger
> scans a QR on the driver's phone and both see the same GPS meter, priced by the official public rate.
>
> **How it was built:** I designed the product, the ride flow and the DevOps plan, and I built the code by
> prompting and directing [Claude Code](https://claude.com/claude-code), Anthropic's AI coding agent.
> I decided what to build, reviewed and tested every change, and I run and deploy it myself.
>
> **Open source:** released under the [MIT License](LICENSE). You are free to use, change and share it.
>
> **Author:** Meetthage Hirusha Sipsara Silva ([@HirushaSipsara](https://github.com/HirushaSipsara))

A fair-fare meter for Sri Lankan tuk-tuks. The passenger picks a destination and sees an
estimated fare, scans a one-time QR on the driver's phone, and both phones show the same
GPS-metered fare, priced by the official rate the fare authority sets. No app to install,
no passenger account, cash payment as today.

This is a bare-minimum MVP. Its main job is to be a realistic system for learning DevOps:
containers, Kubernetes, Helm, CI/CD, GitOps, monitoring and infrastructure as code.

## Documentation

All design and build documentation is in [`docs/`](docs/README.md):

- [Architecture overview](docs/architecture.md): the target system on one page, with a diagram.
- [Architecture guide (HTML)](docs/architecture.html): the full illustrated guide. Download it and open it in a browser.
- [Build log](docs/build-log.md): what was built each day and how it was checked.
- [Decisions](docs/decisions/): why each tool was chosen.
- [Runbooks](docs/runbooks/): how to deploy, roll back, rotate secrets and restore.

## Run it

```bash
cp .env.example .env        # change the tokens
docker compose up -d --build
```

Open http://localhost:8080 (or the port you set in `WEB_PORT`).

The UI is plain HTML, CSS and JavaScript modules (no build step), mobile-first, in English, Sinhala and Tamil. Sinhala and Tamil text should be reviewed by a native speaker before a pilot.

| Page | URL | Who |
| --- | --- | --- |
| Plan a ride, get an estimate | `/` | Passenger |
| Live meter (opened by the QR) | `/ride.html?c=CODE` | Passenger |
| Sign up, New ride QR, earnings | `/driver.html` | Driver |
| Current ride: start, navigate, end | `/drive.html?id=TRIP` | Driver |
| Approve drivers, set rates | `/admin.html` (token = `ADMIN_TOKEN`) | Fare authority |
| Receipt and rating | `/receipt.html?id=TRIP` | Passenger |
| Live trip for family | `/track.html?s=TOKEN` | Anyone with the link |
| Open data dashboard (anonymised) | `/stats.html` | Public |

### Two-minute demo on one laptop

1. Open `/driver.html` and register (or sign in with phone + PIN).
2. In another window open `/authority/`, sign in with the admin key, click **Approve**.
3. Back on the driver page, tap **New ride**. A QR and a 10-character code appear.
4. In a third window open `/passenger.html`, search a destination (or tap the map) to see the estimate.
5. Type the code in **No camera?** and click **Connect**.
6. The driver's phone jumps to **Current ride** (`/drive.html`). It shows where the passenger is going,
   **Navigate in Google Maps**, the meter, and **Start trip** / **End trip**.
7. On the driver page tick **Demo mode**, tap **Start trip**, watch both screens count up, then **End trip**.
   The passenger page is view-only (driver details, meter, map, Share, SOS) and moves to the receipt when the driver ends.

### Who controls the meter

Only the driver's phone starts the trip, sends the GPS points and ends it
(`POST /api/trip/driver/trips/:id/start|points|end` with `x-driver-secret`, checked against driver-api and the trip's driver).
The passenger's key (`x-trip-key`) is now only for the route line and the rating.
**Navigate in Google Maps** uses the free universal link
`https://www.google.com/maps/dir/?api=1&destination=LAT,LNG&travelmode=driving`: no API key, it opens the Maps app on phones.
While the driver is in Google Maps the browser may pause GPS; when they come back, the next point is counted as a straight line
from the last one (the 80 km/h jump filter still applies), so the fare can be slightly under the road distance, never over.

### On real phones

Phone browsers only give GPS to HTTPS pages. Easiest options:

- `cloudflared tunnel --url http://localhost:8080` and set `PUBLIC_URL` to the https address it prints, or
- deploy to a small VM with a domain and put Caddy in front for automatic HTTPS.

Restart with `docker compose up -d` after changing `PUBLIC_URL` (QR codes point there).

## Architecture

```
phones ──> web (nginx: static pages + /api gateway)
              ├── /api/driver/ ──> driver-api   ── Postgres (driver_db)
              └── /api/trip/   ──> trip-service ── Postgres (trip_db)
                                        └──(internal token)──> driver-api
```

| Service | Does | Port |
| --- | --- | --- |
| `web` | Static pages, reverse proxy, blocks `/metrics` and `/internal` from outside | 80 (8080 on host) |
| `driver-api` | Drivers, approval, fare rates, one-time ride codes + QR, audit log | 3001 |
| `trip-service` | Estimate, scan-to-connect, GPS filtering, distance, fare, receipt, rating, share link | 3002 |
| `postgres` | One server, one database per service | 5432 |

Every service:

- reads all config from environment variables (12-factor),
- exposes `GET /healthz` (checks the database) and `GET /metrics` (Prometheus),
- logs JSON to stdout,
- keeps no state on disk, so it can scale horizontally.

Fare: `first_km + max(0, km - 1) × per_km`, rounded to the rupee. Seeded with the Western
Province RPTA rate from 24 Mar 2026 (Rs. 110 first km, Rs. 90 each extra km).
GPS points are dropped if accuracy is worse than 30 m, if they imply more than 80 km/h,
or if they move less than 3 m (standing-still jitter).

Useful metrics: `trip_service_trips_total{event}`, `trip_service_active_trips`,
`trip_service_gps_points_total{result}`, `trip_service_trip_fare_rs`,
`driver_api_ride_codes_issued_total`, `*_http_requests_total`.

## Tests

```bash
cd services/trip-service && npm install && npm test
```

## DevOps roadmap (the real point of this repo)

Two weeks, one working piece per day. Details for each step are in the
[architecture guide](docs/architecture.html) and progress is in the [build log](docs/build-log.md).

- [ ] **CI with Jenkins (days 1-2):** Jenkins in Docker, multibranch `Jenkinsfile`: test, build all three images, scan with Trivy, push to GHCR.
- [ ] **Kubernetes on kind (days 3-5):** Deployments, Services, ConfigMap, Secrets, probes, a Postgres StatefulSet, Traefik Ingress, HPA on trip-service.
- [ ] **Helm (day 6):** one chart with `values-dev.yaml` and `values-prod.yaml`.
- [ ] **Argo CD (day 7):** GitOps from a separate `fairride-gitops` repo; Jenkins bumps the image tag.
- [ ] **Observability (days 8-9):** kube-prometheus-stack, ServiceMonitors, a Grafana dashboard, alerts, k6 load test.
- [ ] **Terraform (day 10):** Rocky Linux VMs and network.
- [ ] **Ansible + kubeadm (days 11-12):** build the VM cluster and deploy the same chart through Argo CD.
- [ ] **Hardening (day 13):** NetworkPolicy, Sealed Secrets, Postgres backups; optional GitHub Actions comparison.
- [ ] **Wrap-up (day 14):** README, diagrams, demo.

## Licence

Open source under the [MIT License](LICENSE). Copyright (c) 2026 Meetthage Hirusha Sipsara Silva.
Idea, product design and DevOps by [Meetthage Hirusha Sipsara Silva](https://github.com/HirushaSipsara); code written with Claude Code under their direction.
