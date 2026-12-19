# 0007: kind and plain manifests for the first Kubernetes deploy

- **Status:** accepted
- **Date:** 2026-12-19

## Context
Day 3 is the first time the app runs on Kubernetes. We need a cluster on the Windows PC,
a simple way to describe the app, and a way to get the private GHCR images into the cluster.
The web image's nginx config also pointed at Docker's own DNS (`127.0.0.11`), which does not
exist inside Kubernetes.

## Decision
- A local **kind** cluster named `fairride` (1 control plane, 2 workers) from `k8s/kind-config.yaml`.
- Plain YAML in `k8s/` (Namespace, Deployments, Services), applied with `kubectl apply -k k8s`.
  `k8s/kustomization.yaml` holds the image tag in one place.
- Images get into the cluster with `kind load docker-image`: they are the exact images Jenkins
  built and pushed, taken from the PC's Docker engine. A GHCR pull secret comes on Day 4.
- `web/nginx.conf` becomes `web/default.conf.template`. The nginx image fills in the DNS server
  (`NGINX_LOCAL_RESOLVERS`) and the service names (`DRIVER_API_HOST`, `TRIP_SERVICE_HOST`) at start,
  so one image works in Docker Compose and in Kubernetes.

## Alternatives considered
- **Docker Desktop's built-in Kubernetes or minikube:** fine, but kind makes multi-node clusters
  from one file and is what many CI systems use.
- **Helm now:** more to learn at once; the chart comes on Day 6, built from these files.
- **Pull secret now:** needs a third token; it fits Day 4 with the other Secrets.

## Consequences
- Day 3 Postgres uses `emptyDir`: data is lost when its pod is deleted. Day 4 fixes this with a
  StatefulSet and a PersistentVolumeClaim.
- Passwords and tokens are plain text in the YAML (lab values only). Day 4 moves them to Secrets.
- After every new `main` build, the tag in `k8s/kustomization.yaml` is changed by hand and the
  images loaded again. Day 7 automates this with Jenkins and Argo CD.
