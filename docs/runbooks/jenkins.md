# Runbook: Jenkins

**When to use it:** starting, stopping, rebuilding, backing up or restoring the Jenkins that
runs the FairRide LK pipeline. Background and setup steps: [Jenkins Day 1 guide](../guides/jenkins-day1-guide.pdf).

**What you need:** Docker Desktop running, the repo at `F:\Projects\fairride-lk`, PowerShell.

| Item | Value |
| --- | --- |
| UI | `http://localhost:8090` |
| Container | `jenkins` (image `fairride-jenkins:<version>`, built from `ci/jenkins/Dockerfile`) |
| Data volume | `fairride-ci_jenkins_home` (jobs, credentials, build history, plugins) |
| Credentials | `github` (fine-grained token, read `fairride-lk`), `ghcr` (classic token, `write:packages`, Day 2) |

## Start, stop, logs

```powershell
cd F:\Projects\fairride-lk\ci\jenkins
docker compose up -d            # start (builds the image the first time)
docker compose logs -f jenkins  # watch logs; Ctrl+C stops watching only
docker compose stop             # stop, keeps all data
docker compose restart          # restart
```

**Check it worked:** `http://localhost:8090` loads and `docker exec jenkins docker ps` lists containers.

## First-time admin password

```powershell
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

## Upgrade Jenkins or plugins

1. Change the version in `ci/jenkins/Dockerfile` (`FROM jenkins/jenkins:<new>-lts-jdk21`) and the
   `image:` tag in `docker-compose.yml`. Read the LTS changelog first.
2. Back up (below).
3. `docker compose up -d --build`
4. **Check:** Manage Jenkins shows the new version; run one build of `main`.

**Undo:** put the old version back, `docker compose up -d --build`; restore the backup if the data
was migrated.

## Back up `jenkins_home`

```powershell
cd F:\Projects
docker run --rm -v fairride-ci_jenkins_home:/data -v ${PWD}:/backup alpine tar czf /backup/jenkins_home-backup.tgz -C /data .
```

Keep the `.tgz` **outside the repo**: it holds the encrypted credentials and the key to decrypt them.

## Restore `jenkins_home`

```powershell
cd F:\Projects\fairride-lk\ci\jenkins
docker compose down
docker volume rm fairride-ci_jenkins_home
docker volume create fairride-ci_jenkins_home
cd F:\Projects
docker run --rm -v fairride-ci_jenkins_home:/data -v ${PWD}:/backup alpine tar xzf /backup/jenkins_home-backup.tgz -C /data
cd F:\Projects\fairride-lk\ci\jenkins
docker compose up -d
```

**Check:** you can log in with your old admin user and the `fairride-lk` job shows its history.

## Rotate a GitHub token

1. GitHub → Settings → Developer settings → create the new token with the same permissions.
2. Jenkins → Manage Jenkins → Credentials → the credential (`github` or `ghcr`) → Update → paste.
3. **Check:** `fairride-lk` → Scan Repository Now succeeds (for `github`), or a `main` build pushes (for `ghcr`).
4. Delete the old token on GitHub.
