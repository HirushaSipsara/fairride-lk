# 0004: Postgres runs as a StatefulSet with the official image

- **Status:** accepted
- **Date:** 2026-12-13

## Context
Postgres is the only stateful part. It must keep data across pod restarts and create
`driver_db` and `trip_db` on first start.

## Decision
A StatefulSet with one replica, the official `postgres:17` image, a PersistentVolumeClaim, and
`db/init.sql` mounted from a ConfigMap into `/docker-entrypoint-initdb.d`.

## Alternatives considered
- **Bitnami Postgres chart:** Bitnami moved most free images to a legacy repository in 2025.
- **CloudNativePG operator:** better for production (backups, failover); a later upgrade.

## Consequences
Teaches StatefulSets and PVCs directly. No automatic failover; backups need a CronJob (Day 13).
