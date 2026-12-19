# Build log

One entry per working day. Fill in **Done**, **How I checked** and **Evidence** at the end of each day.

| Day | Goal | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Jenkins in Docker, first pipeline: test and build | Done | PR #5, first green builds on `main` and `ci/jenkins` |
| 2 | Trivy scan, credentials, push to GHCR | Done | [Day 2 guide (PDF)](guides/jenkins-day2-guide.pdf), [ADR 0006](decisions/0006-trivy-gate.md) |
| 3 | kind cluster and first manifests | Done | [Day 3 guide (PDF)](guides/k8s-day3-guide.pdf), [ADR 0007](decisions/0007-kind-and-plain-manifests.md) |
| 4 | ConfigMaps, Secrets, probes, Postgres StatefulSet | Not started | |
| 5 | Traefik Ingress, metrics-server, HPA | Not started | |
| 6 | Helm chart with dev and prod values | Not started | |
| 7 | Argo CD and the GitOps repo; Jenkins bumps the tag | Not started | |
| 8 | kube-prometheus-stack, ServiceMonitors, dashboard | Not started | |
| 9 | Alerts and k6 load test | Not started | |
| 10 | Terraform: VMs and network | Not started | |
| 11 | Ansible: prepare Rocky Linux and run kubeadm | Not started | |
| 12 | Bootstrap the VM cluster from Git | Not started | |
| 13 | Hardening, plus an optional GitHub Actions comparison | Not started | |
| 14 | README, diagram, CV bullets, demo | Not started | |

## Entries

### Day 1–2 prep: Jenkins learning guide (14 Dec 2026)

**Done:** wrote [guides/jenkins-days-1-2.md](guides/jenkins-days-1-2.md): Jenkins concepts
(controller, agents, jobs, Jenkinsfile, credentials, plugins, multibranch, pollSCM) mapped to
GitHub Actions, then 11 labs from Jenkins in Docker on port 8090 to a multibranch pipeline
that tests, builds, scans with Trivy and pushes to GHCR.
**How I checked:** guide matches [architecture.md](architecture.md) and
[ADR 0001](decisions/0001-jenkins-as-main-ci.md); Jenkins LTS 2.580.3 and Trivy 0.76.1 pinned
from their release pages; GHCR needs a classic token (GitHub Packages docs).
**Problems:** none yet. Lab results go in the Day 1 and Day 2 entries below.
**Evidence:** this commit.

### Day 1: Jenkins in Docker, first pipeline (18 Dec 2026)

**Done:** added `ci/jenkins/Dockerfile` (Jenkins LTS 2.580.3 + Docker CLI + 8 plugins as code),
`ci/jenkins/docker-compose.yml` (port 8090, `jenkins_home` volume, Docker socket), a `Jenkinsfile`
with Tag, Test and Build stages and `pollSCM` every 2 minutes, `.gitattributes` for LF line
endings, the [Jenkins runbook](runbooks/jenkins.md) and the [Day 1 guide (PDF)](guides/jenkins-day1-guide.pdf).
**How I checked:** Jenkins 2.580.3 at `http://localhost:8090`; created the `github` credential (fine-grained token) and the `fairride-lk` multibranch job. The scan found a `Jenkinsfile` on `main` and `ci/jenkins`. `main` #1: SUCCESS, 3 images `sha-4b0e232`. `ci/jenkins` #1: SUCCESS, 3 images `sha-0297d0c`. GitHub shows the `continuous-integration/jenkins/branch` check on the commit. Tests: trip-service 4/4 passed; driver-api has 0 tests (green means nothing failed, not tested; adding tests is a follow-up).
**Problems:** (1) `docker exec jenkins docker ps` failed with `permission denied ... /var/run/docker.sock`. On Docker Desktop the socket is `srw-rw---- root:root` (gid 0) and the `jenkins` user (uid 1000) is not in group 0. Fix: `group_add: ["0"]` in `ci/jenkins/docker-compose.yml` (no need to run Jenkins as root). Checked: Jenkins 2.580.3 up, Docker client 29.10.2 / engine 29.1.3 reachable from Jenkins, `node:24-alpine` = v24.24.0. (2) First branch scan failed with `FATAL: Invalid scan credentials HirushaSipsara/****** to connect to https://api.github.com`. The token itself was valid (`curl` with it returned 200). Re-pasting the token and scanning again worked, but later the same error came back with an unchanged credential: the real cause was the Clash VPN DNS on the PC failing to resolve `api.github.com` (Jenkins reports that as invalid credentials). Fix: quit Clash before builds, then Scan Repository Now.
**Evidence:** PR #5; screenshot of the Pipeline Overview to add as `docs/images/day1-pipeline.png`.

### Day 2: Trivy scan gate and push to GHCR (19 Dec 2026)

**Done:** `Jenkinsfile` gains `TRIVY = aquasec/trivy:0.76.1`, a **Scan** stage (fails on fixable
HIGH/CRITICAL CVEs in all 3 images, every branch) and a **Push** stage (`main` only, logs in to
GHCR with the `ghcr` credential, pushes `sha-` tagged images), plus `docker logout` in
`post { always }`. [ADR 0006](decisions/0006-trivy-gate.md) records the gate policy.
**How I checked:** ran Trivy by hand on the Day 1 images first (all three failed, see Problems).
After the fix, `ci/day2` #2 and the PR build passed Scan with 0 fixable HIGH/CRITICAL in all three
images, with Push skipped. Created the `ghcr` credential (classic token, `write:packages` only, made
with `https://github.com/settings/tokens/new?scopes=write:packages` so GitHub does not add `repo`).
Merged PR #8; `main` #9 pushed `fairride-driver-api`, `fairride-trip-service` and `fairride-web`
tagged `sha-8ce6b48` (= short commit of `main`). The app still starts with the new images
(`docker compose up`, all containers healthy, `/healthz` 200).
**Problems:** the first `ci/day2` build went red at Scan, so the gate worked. The CVEs came from the
base images, not our code: driver-api and trip-service 25 HIGH each (`tar` 7.5.22 bundled inside
npm, plus busybox/ssl_client 1.38.0-r9), web 77 HIGH + 1 CRITICAL (brotli-libs, curl, expat,
libxml2, openssl in `nginx:1.29-alpine`). `--pull` alone did not help, because the newest base images
still had them. Fix: `apk upgrade --no-cache` in all three Dockerfiles, and remove npm/npx from the
Node runtime images after `npm ci` (the app only needs `node`). Test images with these changes scanned
0 HIGH / 0 CRITICAL. Also: (1) GitHub forces `repo` when you tick `write:packages` on a classic token;
the prefilled URL above avoids it. (2) `main` #8 pushed two images, then GHCR answered `denied` on the
brand-new `fairride-web` package; a re-run (#9, Restart from Stage) pushed all three. (3) Some builds
and scans failed with `UnknownHostException: api.github.com` from the Clash VPN DNS on the PC; quit
Clash before important builds. (4) Jenkins URL was unset (`unconfigured-jenkins-location` in GitHub
check links); set it under Manage Jenkins → System.
**Evidence:** PR #8; `main` build #9; packages at https://github.com/HirushaSipsara?tab=packages; ![GHCR packages](images/day2-ghcr-packages.png)

### Day 3: kind cluster and first manifests (19 Dec 2026)

**Done:** FairRide now runs on a local Kubernetes cluster called `fairride` (kind v0.33.0, Kubernetes
v1.37.0, kubectl v1.34.1): 1 control plane and 2 workers. The files in `k8s/` start 7 pods (2 web,
2 driver-api, 2 trip-service, 1 Postgres) and 4 Services. The image tag is set in one place,
`k8s/kustomization.yaml`, and is now `sha-d9bbea5`, the `main` build #12 on Jenkins.
[ADR 0007](decisions/0007-kind-and-plain-manifests.md) explains why kind and plain manifests, and the
[kind runbook](runbooks/kind.md) has the daily commands.
**How I checked:** loaded the 3 images with `kind load docker-image` and ran `kubectl apply -k k8s`. All 3 nodes
were `Ready` and all 7 pods `Running` 1/1 in under a minute. Through `port-forward` on port 8080, the home
page, `/healthz`, `/api/driver/healthz`, `/api/trip/healthz` and `/api/driver/rates` all returned 200. Then I
broke things on purpose:

- **Deleted both web pods:** two new ones were running about 2 seconds later. The port-forward stopped,
  because it was tied to one of the old pods, so I started it again.
- **Scaled trip-service from 2 to 4:** the new pods were up in about 1 second. Then I scaled back to 2.
- **Rolling update and undo of driver-api:** both finished in a few seconds, but not with zero downtime.
  I called the API the whole time and 8 of 112 calls failed (6 were 502, 2 got no answer).
- **Deleted the Postgres pod:** the new database was empty, with no tables. Restarting driver-api and
  trip-service created the tables and the default rates again. I did it a second time without restarting
  anything by hand: driver-api crashed and the rates page gave 502, then Kubernetes restarted the pods and the
  rates were back in about 20 seconds. Saved data, such as registered drivers, would still be lost.

**Problems:** (1) driver-api and trip-service each restarted 3 times on the first start with
`ECONNREFUSED` on port 5432, because Postgres was not ready yet. Kubernetes kept restarting them until it
worked. (2) The failed calls during the rolling update: the likely cause is that there are no readiness probes yet, so a
new pod can get traffic before the app is listening. Probes come on Day 4. (3) Postgres uses `emptyDir`, so its data
goes away with the pod. Day 4 moves it to a StatefulSet with a real disk. (4) The web image had Docker's DNS address
(`127.0.0.11`) fixed in the nginx config, which does not exist in Kubernetes. It was changed in PR #10, before
this deploy. (5) `git pull` stopped because an untracked copy of the Day 1 PDF was in the way. It was the same as the
one in Git, so adding it with `git add` let the pull finish. (6) The first Jenkins build of PR #11 failed
with `Could not resolve host: github.com`. Clash was running on the PC, and it has caused this DNS error before. A few
minutes later the same lookup worked, so a new build was enough.
**Evidence:** PR #10; `main` build #12; the pods and the app before the break tests:

![Nodes and pods](images/day3-pods.png)

![FairRide running on kind](images/day3-app.png)

## Entry template

```markdown
### Day N: <goal>

**Done:** what now exists (files, jobs, resources).
**How I checked:** commands run and what they showed.
**Problems:** what broke and how it was fixed.
**Evidence:** link to the pipeline run, screenshot in docs/images/, commit.
```
