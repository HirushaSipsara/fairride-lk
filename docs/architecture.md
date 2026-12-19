# Architecture overview

> The full illustrated version is [architecture.html](architecture.html). This page is the short
> version that renders on GitHub.

FairRide LK is a QR-based fair-fare meter for tuk-tuks: three small services and Postgres.
Code goes into Git; Jenkins tests, builds and scans it; Argo CD deploys it to Kubernetes;
Prometheus and Grafana watch it. The cluster runs on Rocky Linux VMs created by Terraform and
configured by Ansible (and on kind for local work).

```mermaid
flowchart LR
  dev[Developer] -->|git push| app[App repo<br/>fairride-lk]
  app -->|polled every 2 min| jenkins[Jenkins<br/>test, build, Trivy scan]
  jenkins -->|push image sha-xxxxxxx| ghcr[(GHCR)]
  jenkins -->|bump image tag| gitops[GitOps repo<br/>Helm chart + values]
  subgraph cluster[Kubernetes cluster]
    argocd[Argo CD] --> ns
    subgraph ns[namespace fairride]
      ingress[Ingress<br/>Traefik] --> web[web<br/>nginx]
      web --> trip[trip-service]
      web --> driver[driver-api]
      trip -->|internal token| driver
      trip --> pg[(Postgres<br/>StatefulSet + PVC)]
      driver --> pg
    end
    prom[Prometheus] -->|scrape /metrics| trip
    prom --> driver
    prom --> grafana[Grafana]
    prom --> am[Alertmanager]
  end
  gitops -->|watched by| argocd
  ghcr -->|nodes pull| cluster
  phones[Phones] -->|HTTPS| ingress
  tf[Terraform + Ansible] -->|VMs, kubeadm| cluster
```

## Components

| Component | Role | Port | Health / metrics |
| --- | --- | --- | --- |
| `web` (nginx) | Static pages and `/api` gateway; blocks `/metrics` and `/internal` from outside | 80 | `/healthz` |
| `driver-api` (Node, Fastify) | Drivers, approvals, fare rates, one-time ride codes and QR, audit log | 3001 | `/healthz`, `/metrics` |
| `trip-service` (Node, Fastify) | Estimates, scan-to-connect, GPS filtering, fare, receipts, ratings, sharing | 3002 | `/healthz`, `/metrics` |
| Postgres 17 | `driver_db` and `trip_db`, one database per service | 5432 | `pg_isready` |

## Delivery flow

1. A push to any branch: Jenkins (multibranch pipeline) runs tests, builds three images and scans them with Trivy.
2. On `main` only: images are pushed to GHCR tagged with the short git SHA, and Jenkins commits the new tag to the GitOps repo.
3. Argo CD sees the GitOps repo change, renders the Helm chart and rolls out new pods.
4. Rollback is a `git revert` in the GitOps repo. Manual changes in the cluster are reverted by Argo CD self-heal.

## Platform choices

See [decisions/](decisions/) for the reasoning:
Jenkins as main CI, a separate GitOps repo, Traefik as the Ingress controller,
the official Postgres image in a StatefulSet, Sealed Secrets for secrets in Git, and a Trivy scan gate before images are published.
