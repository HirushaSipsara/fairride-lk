# 0001: Jenkins is the main CI/CD tool

- **Status:** accepted
- **Date:** 2026-12-13

## Context
The pipeline must test, build, scan with Trivy, push images to GHCR and bump the image tag in the
GitOps repo. I already have experience with GitHub Actions and want hands-on Jenkins experience.

## Decision
Run Jenkins (LTS) in Docker on the development PC, with a multibranch pipeline driven by a
`Jenkinsfile` in this repo. Jenkins polls GitHub every 2 minutes, because GitHub cannot reach a
home PC for webhooks. Images are built through the host Docker engine (mounted socket).

## Alternatives considered
- **GitHub Actions:** simpler and hosted, but already familiar, so less to learn. May be added on Day 13 as a short comparison.
- **Jenkins inside the Kubernetes cluster with Kubernetes agents:** closer to production, but needs a working cluster first; a possible later upgrade.

## Consequences
- I maintain Jenkins: plugin updates and backups of `jenkins_home`.
- Mounting the Docker socket gives Jenkins root-level access to the host. Acceptable for a lab; production would use separate agents or Kaniko.
- Port 8090 for Jenkins, because the app's web container uses 8080.
