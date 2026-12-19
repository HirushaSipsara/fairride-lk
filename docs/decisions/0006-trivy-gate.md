# 0006: Trivy scan gate before publishing images

- **Status:** accepted
- **Date:** 2026-12-19

## Context
Images go to GHCR and later to Kubernetes. A known, fixable vulnerability should stop a
release before it is published, without blocking on issues nobody can fix yet.

## Decision
Every build scans the three images with Trivy (pinned `aquasec/trivy:0.76.1`) before Push.
The build fails on HIGH or CRITICAL findings that have a fixed version (`--ignore-unfixed`).
Accepted exceptions go in `.trivyignore`, one CVE per line, each with a reason and a
re-check date. Push to GHCR runs on `main` only.

## Alternatives considered
- **Fail on every severity:** too noisy; LOW/MEDIUM would block most builds.
- **Report only, never fail:** a scan nobody acts on is decoration.
- **Trivy `latest`:** rejected after the March 2026 Trivy supply-chain compromise
  (malicious 0.69.4, and 0.69.5/0.69.6 on Docker Hub). Upgrades are deliberate.

## Consequences
- A new CVE in a base image can turn `main` red with no code change; fix by rebuilding
  (`--pull`), bumping the base image or updating a dependency.
- The Trivy database is cached in the `trivy-cache` Docker volume.
