# 0003: Traefik is the Ingress controller

- **Status:** accepted
- **Date:** 2026-12-13

## Context
The cluster needs an Ingress controller for HTTPS traffic from phones. The long-time default,
Ingress NGINX, was retired by the Kubernetes project in March 2026 and no longer gets fixes
(https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/).

## Decision
Use Traefik, installed with its Helm chart, serving standard `Ingress` objects.

## Alternatives considered
- **Ingress NGINX:** retired, so not safe to start with.
- **Gateway API (for example Envoy Gateway):** the future standard, but more concepts at once; Traefik supports it, so it can be a stretch goal.

## Consequences
Standard `Ingress` YAML and most tutorials still apply. The app's own `web` container keeps using plain nginx; that is unrelated to the controller.
