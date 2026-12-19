# Runbook: the local kind cluster

**When to use it:** creating, deploying to, checking or deleting the local Kubernetes cluster.
Background and the full walk-through: [Kubernetes Day 3 guide](../guides/k8s-day3-guide.pdf).

**What you need:** Docker Desktop running, `kind` and `kubectl` installed
(`winget install Kubernetes.kind` and `winget install Kubernetes.kubectl`), the repo at `F:\Projects\fairride-lk`, PowerShell.

| Item | Value |
| --- | --- |
| Cluster name | `fairride` (kubectl context `kind-fairride`) |
| Nodes | `fairride-control-plane`, `fairride-worker`, `fairride-worker2` (Docker containers) |
| Namespace | `fairride` |
| Manifests | `k8s/` (apply with `kubectl apply -k k8s`) |
| Open the app | `kubectl -n fairride port-forward svc/web 8080:80` then `http://localhost:8080` |

## Create the cluster

```powershell
cd F:\Projects\fairride-lk
kind create cluster --config k8s/kind-config.yaml
kubectl get nodes
```

**Check it worked:** three nodes, all `Ready` within a minute.

## Deploy a new version

```powershell
$TAG = "sha-xxxxxxx"     # short commit of the main build on Jenkins
(Get-Content k8s\kustomization.yaml) -replace 'sha-[0-9a-f]{7}', $TAG | Set-Content k8s\kustomization.yaml
kind load docker-image --name fairride ghcr.io/hirushasipsara/fairride-driver-api:$TAG ghcr.io/hirushasipsara/fairride-trip-service:$TAG ghcr.io/hirushasipsara/fairride-web:$TAG
kubectl apply -k k8s
kubectl -n fairride rollout status deploy/web
```

**Check it worked:** `kubectl -n fairride get pods` shows every pod `Running` and `1/1`.

## Look around and debug

```powershell
kubectl -n fairride get pods -o wide        # which node each pod is on
kubectl -n fairride describe pod <name>     # Events at the bottom say what went wrong
kubectl -n fairride logs deploy/driver-api  # app logs (add --previous after a crash)
kubectl -n fairride get endpoints           # which pod IPs each Service sends to
```

## Undo a bad rollout

```powershell
kubectl -n fairride rollout undo deploy/web
```

## Stop or delete

The cluster keeps running while Docker Desktop runs and comes back after a restart.
To remove it completely (all data in it is lost):

```powershell
kind delete cluster --name fairride
```
