# 0002: Deployment config lives in a separate GitOps repo

- **Status:** accepted
- **Date:** 2026-12-13

## Context
Argo CD deploys whatever Git says. CI must change the image tag after each build.

## Decision
Keep the Helm chart, environment values, SealedSecrets and Argo CD Applications in a separate
repo, `fairride-gitops`. Jenkins commits tag bumps there with an SSH deploy key that can write only to that repo.

## Alternatives considered
- **A `deploy/` folder in this repo:** simpler, but every tag bump would be a commit in the app repo, could retrigger CI, and mixes code history with deploy history.

## Consequences
- Clean deploy history; rollback is a revert in one place.
- Argo CD gets read-only access to the GitOps repo only.
- Two repos to keep in sync; promotion from dev to prod is a pull request that copies the tag.
