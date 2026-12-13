# 0005: Secrets are stored in Git as SealedSecrets

- **Status:** accepted
- **Date:** 2026-12-13

## Context
With GitOps, everything Argo CD deploys must be in Git, but Kubernetes Secrets are only base64-encoded.

## Decision
Install the Sealed Secrets controller. Encrypt secrets with `kubeseal` and commit only the
encrypted `SealedSecret` files to the GitOps repo.

## Alternatives considered
- **External Secrets with a cloud secret manager:** stronger, but needs a cloud account and adds cost.
- **Creating Secrets by hand with kubectl:** breaks the "everything from Git" rule.

## Consequences
Back up the controller's private key: if the cluster is rebuilt without it, the sealed files cannot be decrypted and must be sealed again.
