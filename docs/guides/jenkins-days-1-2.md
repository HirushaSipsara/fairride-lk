# Jenkins from zero: Days 1 and 2

This guide teaches Jenkins by building the real FairRide LK pipeline. Read **Part 1** first:
it explains what every Jenkins word means before you type anything. Then do the labs in
**Part 2 (Day 1)** and **Part 3 (Day 2)** in order. Each lab ends with a checkpoint: do not move
on until the checkpoint passes.

What you will have at the end of Day 2:

- Jenkins running in Docker on your Windows PC at `http://localhost:8090`.
- A **multibranch pipeline** that finds every branch of `fairride-lk` on its own.
- A `Jenkinsfile` that tests both services, builds 3 images, scans them with Trivy and, on
  `main` only, pushes them to GHCR with a `sha-xxxxxxx` tag.
- Jenkins checking GitHub for new commits every 2 minutes.

The GitOps tag bump (step 6 in [architecture.md](../architecture.md)) comes on Day 7, once the
GitOps repo exists. This guide leaves a placeholder for it.

> Where you type commands: **PowerShell** on your PC, inside `F:\Projects\fairride-lk`,
> unless a step says "in the Jenkins UI".

---

## Part 1: Jenkins concepts

### 1.1 What Jenkins is

Jenkins is a program that watches your Git repo and, when code changes, runs a list of
commands for you: install, test, build, scan, push. That idea is **CI** (continuous
integration). Unlike GitHub Actions, nobody hosts Jenkins for you. You run it, you install its
plugins, you back it up. That is exactly why employers ask about it: many companies run their
own Jenkins, and someone has to look after it.

Mental model:

```
 GitHub repo ──(Jenkins asks: anything new?)──> Jenkins controller
                                                   │  reads Jenkinsfile
                                                   ▼
                                       runs stages on an agent/executor
                                       (here: your Docker engine)
                                                   │
                                     test → build → scan → push to GHCR
```

### 1.2 The words you need

| Word | What it means | In FairRide LK |
| --- | --- | --- |
| **Controller** | The Jenkins server itself: web UI, job configs, build history, schedules. Stored in `JENKINS_HOME`. | The `jenkins` container on your PC, UI on port 8090, data in the `jenkins_home` volume. |
| **Agent** | A machine (or container) that actually runs build commands. Large setups have many agents so the controller only coordinates. | We use the **built-in node** (the controller itself) plus short-lived Docker containers (`node:24-alpine`, Trivy). Fine for a lab. |
| **Executor** | One "slot" on an agent that can run one build at a time. | The built-in node has 2 executors by default. |
| **Job** (also "project", "item") | Something Jenkins can run. There are several kinds. | We make one **Multibranch Pipeline** job called `fairride-lk`. |
| **Freestyle job** | The old kind: you configure build steps by clicking in the UI. Hard to review, not in Git. | We do **not** use it. Good to recognise in interviews. |
| **Pipeline** | A job whose steps are written as code (Groovy) instead of clicked in the UI. | Our whole CI. |
| **Jenkinsfile** | The pipeline code, saved as a file named `Jenkinsfile` in the root of the repo. Versioned and reviewed like any code. | `fairride-lk/Jenkinsfile`, written by you in Lab 6. |
| **Declarative vs scripted** | Two syntaxes. **Declarative** starts with `pipeline { }` and has a fixed shape; easy to read. **Scripted** starts with `node { }` and is plain Groovy. | We use declarative, with a tiny `script { }` block where we need a variable. |
| **Stage** | A named group of steps. Shows up as one box in the UI. | `Tag`, `Test`, `Build`, `Scan`, `Push`. |
| **Step** | A single action inside a stage: `sh`, `echo`, `dir`, `withCredentials`… | `sh 'npm ci && npm test'` |
| **Build** (also "run") | One execution of a job, numbered #1, #2, #3… Each has a console log. | Every push makes a new build for that branch. |
| **Workspace** | The folder on the agent where Jenkins checks out your code for a build. | `/var/jenkins_home/workspace/fairride-lk_main` (inside the container). |
| **Plugin** | Jenkins on its own does very little. Almost every feature (Git, Pipelines, Docker, GitHub) is a plugin. | We install 8 plugins in Lab 1. |
| **Credentials** | Jenkins' encrypted store for tokens, passwords and SSH keys. Pipelines refer to them by **ID**, never by value. | `github` (read the repo), `ghcr` (push images), later `gitops-deploy-key`. |
| **Multibranch Pipeline** | A job that scans a repo, finds every branch (and PR) that has a Jenkinsfile, and creates one sub-job per branch. | `fairride-lk » main`, `fairride-lk » feature-x`… |
| **Branch indexing / scan** | The multibranch job checking the repo for new or deleted branches. | Runs every 5 minutes (Lab 9). |
| **pollSCM** | A trigger: "every N minutes, ask Git if there is a new commit; if yes, build". The alternative is a **webhook** (GitHub calls Jenkins), which needs Jenkins to be reachable from the internet. | `pollSCM('H/2 * * * *')`, because GitHub cannot reach your home PC. |
| **`H` in cron** | "Hash": Jenkins picks a fixed but spread-out minute per job so all jobs don't poll at the same second. `H/2` = every 2 minutes, at an offset Jenkins chooses. | |
| **post** | A block that runs after the stages: `always`, `success`, `failure`. Like `if: always()` in Actions. | Log out of GHCR, clean up. |
| **when** | A condition on a stage. | `when { branch 'main' }` for the Push stage. |

### 1.3 You already know GitHub Actions: the translation table

| Idea | GitHub Actions | Jenkins |
| --- | --- | --- |
| Pipeline file | `.github/workflows/ci.yml` (YAML) | `Jenkinsfile` (Groovy, declarative) |
| Who runs it | GitHub-hosted runners | Your controller and agents |
| Trigger on push | `on: push` (GitHub sends the event) | Multibranch scan, `pollSCM`, or a webhook |
| A job's steps | `jobs.build.steps` | `stages { stage { steps { } } }` |
| Run in a container | `container: node:24` | `agent { docker { image 'node:24-alpine' } }` |
| Reusable logic | Marketplace actions | Plugins and shared libraries |
| Secrets | `${{ secrets.X }}` | Credentials store + `withCredentials` |
| Only on main | `if: github.ref == 'refs/heads/main'` | `when { branch 'main' }` |
| Always run cleanup | `if: always()` | `post { always { } }` |
| Logs and history | Actions tab | Build page → Console Output, Pipeline Overview |
| Who upgrades it | GitHub | You (plugins, Jenkins itself, backups) |

### 1.4 Anatomy of a declarative Jenkinsfile

Read this once slowly; every pipeline in this guide follows this shape.

```groovy
pipeline {                          // 1. everything lives inside pipeline { }
  agent any                         // 2. where to run: any free executor

  options {                         // 3. job settings
    timeout(time: 30, unit: 'MINUTES')
  }

  triggers {                        // 4. what starts a build on its own
    pollSCM('H/2 * * * *')
  }

  environment {                     // 5. variables for every stage
    REG = 'ghcr.io/hirushasipsara'
  }

  stages {                          // 6. the ordered list of stages
    stage('Test') {
      steps {
        sh 'echo running tests'     // 7. sh runs a shell command; non-zero exit = stage fails
      }
    }
  }

  post {                            // 8. after all stages
    always  { echo 'done' }
    failure { echo 'something failed' }
  }
}
```

Two Groovy rules that trip up everyone:

1. **Single quotes `'...'` are plain text; double quotes `"..."` interpolate Groovy variables.**
   `sh 'echo $TAG'` lets the *shell* expand `$TAG` (good). `sh "echo ${TAG}"` makes *Groovy*
   paste the value in before the shell runs. For secrets, always use single quotes, or Jenkins
   prints a warning and the secret can leak into logs.
2. **Triple quotes `'''...'''` are for multi-line shell scripts.** Jenkins runs `sh` with
   `set -e -x`: it prints each command and stops at the first one that fails.

### 1.5 How the pieces fit on your PC

```
Windows PC
└── Docker Desktop (one Docker engine)
    ├── container "jenkins"  (controller, UI :8090, Docker CLI inside)
    │      └── talks to the engine through /var/run/docker.sock
    ├── container node:24-alpine   ← started by Jenkins for the Test stage
    ├── container aquasec/trivy    ← started by Jenkins for the Scan stage
    └── images fairride-*:sha-xxxxxxx ← built by Jenkins, pushed to GHCR
```

Jenkins does not run Docker *inside* itself. It has only the Docker **CLI**, and the mounted
socket lets that CLI drive your PC's Docker engine. This is called "Docker outside of Docker".
It is simple and fast, but anyone who controls Jenkins controls your Docker engine (root on the
host). Accepted for a lab ([ADR 0001](../decisions/0001-jenkins-as-main-ci.md)); in an interview,
say that production uses separate agents or rootless builders such as Kaniko or BuildKit.

---

## Part 2: Day 1, Jenkins in Docker and the first pipeline

### Lab 0: Check your tools (5 min)

```powershell
docker version          # Client and Server sections both present
docker compose version  # v2.x
git --version
netstat -ano | findstr :8090   # should print nothing (port is free)
```

Create a branch for today's work:

```powershell
cd F:\Projects\fairride-lk
git switch main
git pull
git switch -c ci/jenkins
```

**Checkpoint:** Docker shows a Server version, port 8090 is free, you are on `ci/jenkins`.

### Lab 1: Build your own Jenkins image (20 min)

The official image `jenkins/jenkins` has Java and Jenkins but **no Docker CLI** and only the
default plugins. We make a small image on top of it, so the setup is code and can be rebuilt any
time.

Create `ci/jenkins/Dockerfile`:

```dockerfile
# Pin the LTS version so a rebuild gives the same Jenkins. Newest LTS on 14 Dec 2026: 2.580.3.
FROM jenkins/jenkins:2.580.3-lts-jdk21

USER root
# Docker CLI only (not the engine): Jenkins drives the PC's engine through the mounted socket.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl gnupg \
 && install -m 0755 -d /etc/apt/keyrings \
 && curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
      > /etc/apt/sources.list.d/docker.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends docker-ce-cli docker-buildx-plugin \
 && rm -rf /var/lib/apt/lists/*
USER jenkins

# Plugins as code. jenkins-plugin-cli also installs each plugin's dependencies.
RUN jenkins-plugin-cli --plugins \
    workflow-aggregator \
    git \
    github-branch-source \
    docker-workflow \
    credentials-binding \
    ssh-agent \
    pipeline-graph-view \
    timestamper
```

What each plugin is for:

| Plugin ID | Why |
| --- | --- |
| `workflow-aggregator` | "Pipeline": the Jenkinsfile engine and declarative syntax. |
| `git` | Clone repos. |
| `github-branch-source` | Lets a multibranch job talk to GitHub (branches, PRs, status checks). |
| `docker-workflow` | "Docker Pipeline": `agent { docker { ... } }`. |
| `credentials-binding` | `withCredentials(...)` to use secrets inside steps. |
| `ssh-agent` | SSH keys in pipelines; needed on Day 7 to push to the GitOps repo. |
| `pipeline-graph-view` | The modern stage view (boxes per stage) on each build. |
| `timestamper` | Adds times to console lines, handy to see slow steps. |

**Checkpoint:** the file exists. You build it in the next lab.

### Lab 2: Run Jenkins with Docker Compose (20 min)

Create `ci/jenkins/docker-compose.yml`:

```yaml
name: fairride-ci

services:
  jenkins:
    build: .
    image: fairride-jenkins:2.580.3
    container_name: jenkins
    restart: unless-stopped
    ports:
      - "8090:8080"            # PC port 8090 → Jenkins port 8080 (FairRide web already uses 8080)
    volumes:
      - jenkins_home:/var/jenkins_home              # all Jenkins data survives restarts
      - /var/run/docker.sock:/var/run/docker.sock   # lets Jenkins use the PC's Docker engine
    environment:
      TZ: Asia/Colombo
      JAVA_OPTS: -Duser.timezone=Asia/Colombo

volumes:
  jenkins_home:
```

Why no port 50000? That port is for remote agents connecting in. We have none.

Start it:

```powershell
cd F:\Projects\fairride-lk\ci\jenkins
docker compose up -d --build
docker compose logs -f jenkins
```

Wait for this line in the logs (1 to 3 minutes the first time), then press Ctrl+C:

```
Jenkins is fully up and running
```

The log also prints an **initial admin password** between two lines of `*`. Or read it with:

```powershell
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

Now open `http://localhost:8090`:

1. Paste the password.
2. Choose **Install suggested plugins** (our 8 are already in; this adds common ones).
3. Create your admin user. Use a real password; this account can run commands on your PC.
4. Instance URL: keep `http://localhost:8090/`.

**Checkpoint:** you see the Jenkins dashboard ("Welcome to Jenkins!").
`docker ps` shows `jenkins` with `0.0.0.0:8090->8080/tcp`.

### Lab 3: Prove Jenkins can use Docker (10 min)

```powershell
docker exec jenkins docker version
docker exec jenkins docker ps
```

Expected: a Client **and** a Server section, then the list of running containers (you will see
`jenkins` itself).

If you get `permission denied while trying to connect to the Docker daemon socket`, the
`jenkins` user (uid 1000) cannot use the socket. Look at its owner:

```powershell
docker exec jenkins ls -ln /var/run/docker.sock
```

- If it shows a group number other than 0 (for example `srw-rw---- 1 0 1001`), add to the
  compose service `group_add: ["1001"]` (use your number), then `docker compose up -d`.
- If the group is `0` and the mode is `srw-rw----`, add `group_add: ["0"]`.
- If the mode is `srwxr-xr-x` (only root can write), the lab fix is `user: root` on the service.
  Write down in the build log that you did this and why.

**Checkpoint:** `docker exec jenkins docker ps` lists containers without an error.

### Lab 4: Your first pipeline, typed in the UI (20 min)

Before using Git, learn the syntax in a throwaway job.

1. Dashboard → **New Item** → name `hello` → **Pipeline** → OK.
2. Scroll to **Pipeline**, Definition: *Pipeline script*. Paste:

```groovy
pipeline {
  agent any
  options { timestamps() }
  stages {
    stage('Hello') {
      steps {
        echo 'Hello from Jenkins'
        sh 'whoami && uname -a'
        sh 'docker version --format "Docker engine {{.Server.Version}}"'
      }
    }
    stage('Inside a Node container') {
      agent {
        docker {
          image 'node:24-alpine'
          reuseNode true          // reuse the same workspace instead of a fresh checkout
        }
      }
      steps {
        sh 'node --version && npm --version'
      }
    }
  }
  post {
    always { echo "Build ${env.BUILD_NUMBER} finished: ${currentBuild.currentResult}" }
  }
}
```

3. **Save** → **Build Now**. Click build **#1** → **Console Output**.

What to look for in the log:

- `+ whoami` → `jenkins` (the `+` lines are the commands, thanks to `set -x`).
- `docker pull node:24-alpine`, then `docker run ... --volumes-from <id> ... node:24-alpine`.
  The Docker Pipeline plugin noticed Jenkins runs in a container and shared its volumes, so the
  Node container sees the same workspace.
- `v24.x` from `node --version`.
- `Finished: SUCCESS`.

Now break it on purpose: change `node --version` to `node --versionn`, build again. See the
stage turn red, read the error, see `post` still run. Fix it back. Reading red builds calmly is
the main Jenkins skill.

**Checkpoint:** build #1 (or a later one) is green and you can explain each `+` line in the log.

### Lab 5: Connect GitHub and create the multibranch job (25 min)

**5a. Make a token for Jenkins to read the repo.** On GitHub: Settings → Developer settings →
Personal access tokens → **Fine-grained tokens** → Generate new token.

- Name: `jenkins-fairride-read`. Expiration: 90 days.
- Repository access: **Only select repositories** → `fairride-lk`.
- Permissions: Contents **Read-only**, Metadata **Read-only** (automatic), Pull requests
  **Read-only**, Commit statuses **Read and write** (Jenkins marks commits green/red on GitHub).

Copy the token now; GitHub shows it once.

**5b. Store it in Jenkins.** Manage Jenkins → Credentials → System → Global credentials →
**Add Credentials**:

- Kind: **Username with password** (the GitHub plugin needs this kind, not "Secret text").
- Username: `HirushaSipsara`. Password: the token.
- ID: `github`. Description: `GitHub read token for fairride-lk`.

**5c. Create the job.** Dashboard → **New Item** → name `fairride-lk` → **Multibranch Pipeline** → OK.

- Branch Sources → Add source → **GitHub**.
  - Credentials: `github`.
  - Repository HTTPS URL: `https://github.com/HirushaSipsara/fairride-lk` → **Validate**
    (expect "Credentials ok. Connected to …").
  - Behaviours: keep the defaults (discover branches, PRs from origin).
- Build Configuration: Mode *by Jenkinsfile*, Script Path `Jenkinsfile`.
- Scan Multibranch Pipeline Triggers: tick **Periodically if not otherwise run**, interval
  **5 minutes** (Lab 9 explains why).
- Save.

Jenkins runs a first **scan** at once. Open **Scan Repository Log**. Because no branch has a
`Jenkinsfile` yet, expect lines like:

```
Checking branch main
      'Jenkinsfile' not found
Finished: SUCCESS
```

That is correct. The job exists; it has nothing to run yet.

**Checkpoint:** the scan log connects to GitHub and lists your branches.

### Lab 6: Jenkinsfile v1, Tag + Test + Build (40 min)

Create `Jenkinsfile` in the **repo root** (no extension):

```groovy
pipeline {
  agent any

  options {
    buildDiscarder(logRotator(numToKeepStr: '20'))   // keep the last 20 builds per branch
    disableConcurrentBuilds()                        // one build per branch at a time
    timeout(time: 30, unit: 'MINUTES')
    timestamps()
  }

  environment {
    REG = 'ghcr.io/hirushasipsara'   // registry paths must be lowercase
  }

  stages {
    stage('Tag') {
      steps {
        script {
          // GIT_COMMIT is set by the checkout. sha-1a2b3c4 points to one exact commit forever.
          env.TAG = "sha-${env.GIT_COMMIT.take(7)}"
        }
        echo "Branch ${env.BRANCH_NAME}, image tag ${env.TAG}"
      }
    }

    stage('Test') {
      agent {
        docker {
          image 'node:24-alpine'
          args '-e HOME=/tmp'   // npm needs a writable home; the container runs as uid 1000
          reuseNode true
        }
      }
      steps {
        dir('services/trip-service') { sh 'npm ci && npm test' }
        dir('services/driver-api')   { sh 'npm ci && npm test' }
      }
    }

    stage('Build') {
      steps {
        sh '''
          docker build --pull -t $REG/fairride-driver-api:$TAG   services/driver-api
          docker build --pull -t $REG/fairride-trip-service:$TAG services/trip-service
          docker build --pull -t $REG/fairride-web:$TAG          web
        '''
      }
    }
  }

  post {
    failure { echo 'Build failed: open the red stage and read its log from the bottom up.' }
  }
}
```

Line by line, the new ideas:

- `env.TAG = ...` inside `script { }`: declarative pipelines do not allow free Groovy, so small
  bits of logic go in a `script` block. Setting `env.X` makes it visible to later stages and to
  the shell as `$X`.
- `dir('services/trip-service')`: like `cd`, but only for the steps inside the braces.
- `npm ci` (not `npm install`): installs exactly what `package-lock.json` says. Always use it in CI.
- `driver-api` has no test files yet; `node --test` then reports `# tests 0` and passes. Adding a
  real test there is a good small task later.
- `--pull`: always fetch the newest base image, so security fixes in `node:24-alpine` reach your
  images. Matters on Day 2 when Trivy checks them.

Commit and push from your PC:

```powershell
git add ci/jenkins/Dockerfile ci/jenkins/docker-compose.yml Jenkinsfile
git commit -m "Add Jenkins in Docker and a first Jenkinsfile: test and build"
git push -u origin ci/jenkins
```

In Jenkins: open `fairride-lk` → **Scan Multibranch Pipeline Now** (we don't wait for the
timer this first time). A sub-job `ci/jenkins` appears (shown as `ci%2Fjenkins` in URLs, because
`/` is escaped) and build #1 starts.

Expected in the console log:

```
Branch ci/jenkins, image tag sha-1a2b3c4
...
# tests 4
# pass 4
...
# tests 0
...
naming to ghcr.io/hirushasipsara/fairride-web:sha-1a2b3c4 done
Finished: SUCCESS
```

Then on your PC:

```powershell
docker images "ghcr.io/hirushasipsara/*"
```

Three images with the same `sha-…` tag. Open the build → **Pipeline Overview** to see the
stage boxes and their times.

**Day 1 checkpoint (all must be true):**

- [ ] `http://localhost:8090` works after `docker compose restart` (data survived).
- [ ] The `fairride-lk` multibranch job shows the `ci/jenkins` branch with a green build.
- [ ] Three images tagged with the commit SHA exist locally.
- [ ] You can explain: controller vs agent, why `--volumes-from`, why single quotes in `sh`.

**Document Day 1** (the docs rule): fill the Day 1 entry in [build-log.md](../build-log.md)
with what you did, the commands that proved it, any error you hit, and a screenshot of the
Pipeline Overview saved as `docs/images/day1-pipeline.png`. Commit it with the code.

---

## Part 3: Day 2, Trivy scan, credentials and push to GHCR

### Lab 7: Learn Trivy by hand first (20 min)

**What Trivy is:** a scanner that lists the OS packages and npm packages inside an image and
compares them with public vulnerability databases (CVEs). Each finding has a severity (LOW,
MEDIUM, HIGH, CRITICAL) and, if one exists, the version that fixes it.

**Why the version is pinned:** in March 2026 attackers published a malicious Trivy release
(v0.69.4, plus Docker Hub tags 0.69.5 and 0.69.6) and moved most `trivy-action` tags. Teams that
used `latest` ran the bad code. Lesson: pin tools to an exact version, upgrade on purpose, and
read the release notes. We pin `aquasec/trivy:0.76.1` (latest on the
[releases page](https://github.com/aquasecurity/trivy/releases) when this was written; check for
a newer one and pin that). This incident is a great interview story about supply-chain risk.

Scan an old image to see what findings look like:

```powershell
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image --severity HIGH,CRITICAL node:16-alpine
```

The first run downloads the vulnerability database (about 1 minute); the `trivy-cache` volume
keeps it for next time. You will see a table per target with Library, Vulnerability ID,
Severity, Installed Version and Fixed Version.

Now scan your own image from Day 1 (use your tag):

```powershell
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache/ aquasec/trivy:0.76.1 image --severity HIGH,CRITICAL --ignore-unfixed ghcr.io/hirushasipsara/fairride-trip-service:sha-1a2b3c4
echo $LASTEXITCODE
```

The flags we will use in the pipeline:

| Flag | Meaning |
| --- | --- |
| `--severity HIGH,CRITICAL` | Only report the serious ones. |
| `--ignore-unfixed` | Skip findings with no fixed version yet: you cannot act on them, so they should not block. |
| `--exit-code 1` | Exit with 1 if anything is found. That is what fails the Jenkins stage. |
| `--no-progress` | Cleaner logs in CI. |

**Checkpoint:** you can read a Trivy table and say which package needs which upgrade.

### Lab 8: Add the Scan stage (25 min)

Add after `Build`:

```groovy
    stage('Scan') {
      steps {
        sh '''
          for s in driver-api trip-service web; do
            docker run --rm \
              -v /var/run/docker.sock:/var/run/docker.sock \
              -v trivy-cache:/root/.cache/ \
              $TRIVY image --exit-code 1 --severity HIGH,CRITICAL \
                --ignore-unfixed --no-progress \
                $REG/fairride-$s:$TAG
          done
        '''
      }
    }
```

and add `TRIVY` to `environment`:

```groovy
  environment {
    REG   = 'ghcr.io/hirushasipsara'
    TRIVY = 'aquasec/trivy:0.76.1'
  }
```

Note: `-v /var/run/docker.sock:...` here is read by the **PC's** engine, so it means the PC's
socket. Trivy reads the image straight from the engine; nothing is pushed yet. That is the point:
**scan before you publish.**

Push the change, wait for the build (or Scan Now). Two possible results, both useful:

- **Green:** no fixable HIGH/CRITICAL issues.
- **Red in Scan:** read the table. Usual fixes, in order of preference:
  1. Rebuild with a newer base (`--pull` already does this) or bump the base tag in the Dockerfile.
  2. Update the npm dependency (`npm update <pkg>` in that service, commit the new lock file).
  3. Only if it truly does not apply to you: add the CVE ID to a `.trivyignore` file in the repo
     root, with a comment saying why and a date to re-check. To let the Trivy container read
     that file, add `--volumes-from jenkins` to the `docker run` (it shares the `jenkins_home`
     volume, so the workspace has the same path) and `--ignorefile "$WORKSPACE/.trivyignore"`.

**Prove the gate works:** on a scratch branch, change `services/trip-service/Dockerfile` to
`FROM node:16-alpine`, push, and watch Scan fail with exit code 1. Delete the scratch branch
afterwards; the next scan removes its job.

**Checkpoint:** you have seen Scan pass once and fail once, and know why each time.

### Lab 9: Polling, so pushes build on their own (15 min)

Two separate timers, and why we want both:

| Timer | Where it is set | What it does |
| --- | --- | --- |
| **Branch indexing** ("Periodically if not otherwise run", 5 min) | Multibranch job config (Lab 5) | Finds **new or deleted branches** and new commits, creates/removes branch jobs. |
| **`pollSCM('H/2 * * * *')`** | `Jenkinsfile` `triggers { }` | For a branch that already has a job, checks **every 2 minutes** for new commits and builds. |

Add to the Jenkinsfile, after `options`:

```groovy
  triggers {
    pollSCM('H/2 * * * *')
  }
```

Important detail: Jenkins only learns about a `triggers` block **after the Jenkinsfile with it
has run once** on that branch. So push it, let one build run, then test:

1. Make a tiny change (for example a comment in `README.md`), commit, push.
2. Do not click anything. Within about 2 minutes a new build starts by itself.
3. Open the build: the cause says **"Started by an SCM change"**. On the branch job, the
   **Polling Log** shows Jenkins asking GitHub and finding the change.

Why not a webhook? A webhook is GitHub calling `http://your-pc:8090/github-webhook/`, and GitHub
cannot reach a PC behind a home router. Polling reverses the direction: Jenkins calls GitHub.
Cost: up to 2 minutes of delay and some API calls. A Cloudflare Tunnel webhook is an optional
upgrade later.

**Checkpoint:** a build started by "SCM change" with no click from you.

### Lab 10: GHCR credentials and the Push stage (30 min)

**10a. Token for pushing images.** GitHub Packages only accepts **classic** personal access
tokens, not fine-grained ones. GitHub → Settings → Developer settings → Personal access tokens →
**Tokens (classic)** → Generate new token (classic):

- Note: `jenkins-ghcr-push`. Expiration: 90 days.
- Scopes: **`write:packages`** (this also ticks `read:packages`). Nothing else.

**10b. Store it in Jenkins.** Credentials → Add Credentials: Kind **Username with password**,
Username `HirushaSipsara`, Password the token, **ID `ghcr`**.

**10c. Add the Push stage** after `Scan`:

```groovy
    stage('Push') {
      when { branch 'main' }   // branches and PRs stop after Scan
      steps {
        withCredentials([usernamePassword(credentialsId: 'ghcr',
                                          usernameVariable: 'GHCR_USER',
                                          passwordVariable: 'GHCR_TOKEN')]) {
          sh '''
            echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
            for s in driver-api trip-service web; do
              docker push $REG/fairride-$s:$TAG
            done
          '''
        }
      }
    }

    // Day 7: stage('Bump GitOps tag') { when { branch 'main' } ... }  ← added later
```

and extend `post`:

```groovy
  post {
    always  { sh 'docker logout ghcr.io || true' }
    failure { echo 'Build failed: open the red stage and read its log from the bottom up.' }
  }
```

What to notice:

- `withCredentials` puts the token in `$GHCR_TOKEN` **only inside its braces**, and Jenkins
  replaces it with `****` if it ever appears in the log.
- `--password-stdin` keeps the token out of the process list. Single quotes keep Groovy from
  pasting it into the command.
- `docker login` saves the token in `/var/jenkins_home/.docker/config.json`; `docker logout` in
  `post { always }` removes it even if a push fails.

**10d. Test both paths.**

1. Push to `ci/jenkins`: Pipeline Overview shows **Push skipped** (grey). Correct: branches never
   publish.
2. Open a pull request `ci/jenkins` → `main` on GitHub. Jenkins builds it as `PR-1` and puts a
   green or red check on the PR (that is the Commit statuses permission).
3. Merge it. Within 2 to 5 minutes `main` builds, and this time Push runs.

On GitHub → your profile → **Packages**, you see `fairride-driver-api`, `fairride-trip-service`
and `fairride-web`, each with the `sha-…` tag of the merge commit. New packages are **private**.
Open each → Package settings → **Connect repository** → `fairride-lk`, so they show on the repo
page. (Kubernetes will need a pull secret for private images; that comes on Day 4.)

**Checkpoint:** three packages on GHCR with the same `sha-…` tag as `git rev-parse --short=7 HEAD`
on `main`.

### Lab 11: Back up Jenkins (10 min)

All Jenkins state (jobs, credentials, history) is in the `jenkins_home` volume. If that volume
is lost, everything you clicked is gone. Make a backup:

```powershell
docker run --rm -v fairride-ci_jenkins_home:/data -v ${PWD}:/backup alpine tar czf /backup/jenkins_home-backup.tgz -C /data .
```

Keep the `.tgz` **outside** the repo (it contains your encrypted credentials and the key to
decrypt them). Restoring is the same command with `tar xzf` into an empty volume. Writing the
restore steps as `docs/runbooks/jenkins-backup-restore.md` is a good Day 2 docs task.

### The complete Day 2 Jenkinsfile

<details>
<summary>Click to expand</summary>

```groovy
pipeline {
  agent any

  options {
    buildDiscarder(logRotator(numToKeepStr: '20'))
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
    timestamps()
  }

  triggers {
    pollSCM('H/2 * * * *')
  }

  environment {
    REG   = 'ghcr.io/hirushasipsara'
    TRIVY = 'aquasec/trivy:0.76.1'
  }

  stages {
    stage('Tag') {
      steps {
        script {
          env.TAG = "sha-${env.GIT_COMMIT.take(7)}"
        }
        echo "Branch ${env.BRANCH_NAME}, image tag ${env.TAG}"
      }
    }

    stage('Test') {
      agent {
        docker {
          image 'node:24-alpine'
          args '-e HOME=/tmp'
          reuseNode true
        }
      }
      steps {
        dir('services/trip-service') { sh 'npm ci && npm test' }
        dir('services/driver-api')   { sh 'npm ci && npm test' }
      }
    }

    stage('Build') {
      steps {
        sh '''
          docker build --pull -t $REG/fairride-driver-api:$TAG   services/driver-api
          docker build --pull -t $REG/fairride-trip-service:$TAG services/trip-service
          docker build --pull -t $REG/fairride-web:$TAG          web
        '''
      }
    }

    stage('Scan') {
      steps {
        sh '''
          for s in driver-api trip-service web; do
            docker run --rm \
              -v /var/run/docker.sock:/var/run/docker.sock \
              -v trivy-cache:/root/.cache/ \
              $TRIVY image --exit-code 1 --severity HIGH,CRITICAL \
                --ignore-unfixed --no-progress \
                $REG/fairride-$s:$TAG
          done
        '''
      }
    }

    stage('Push') {
      when { branch 'main' }
      steps {
        withCredentials([usernamePassword(credentialsId: 'ghcr',
                                          usernameVariable: 'GHCR_USER',
                                          passwordVariable: 'GHCR_TOKEN')]) {
          sh '''
            echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
            for s in driver-api trip-service web; do
              docker push $REG/fairride-$s:$TAG
            done
          '''
        }
      }
    }

    // Day 7: stage('Bump GitOps tag') goes here (main only, uses the gitops-deploy-key credential).
  }

  post {
    always  { sh 'docker logout ghcr.io || true' }
    failure { echo 'Build failed: open the red stage and read its log from the bottom up.' }
  }
}
```

</details>

**Day 2 checkpoint (all must be true):**

- [ ] A branch build runs Test, Build, Scan and shows Push as skipped.
- [ ] A `main` build pushes three images to GHCR with the `sha-…` tag.
- [ ] A push with no clicks starts a build ("Started by an SCM change").
- [ ] You have seen Trivy fail a build on purpose.
- [ ] `jenkins_home` backup exists outside the repo.
- [ ] Build log Day 2 entry written, with a screenshot of the GHCR packages page.

---

## Common errors and fixes

| You see | Cause | Fix |
| --- | --- | --- |
| `Bind for 0.0.0.0:8090 failed: port is already allocated` | Something else uses 8090. | `netstat -ano \| findstr :8090`, stop that program, or change the left side of `8090:8080`. |
| UI shows "Please wait while Jenkins is getting ready" for long | First start, plugins loading. | Wait; watch `docker compose logs -f jenkins`. |
| `permission denied ... /var/run/docker.sock` | `jenkins` user can't use the socket. | Lab 3 decision list (`group_add` or `user: root`). |
| `docker: not found` in a build | Image built without the CLI, or you ran plain `jenkins/jenkins`. | `docker compose up -d --build` from `ci/jenkins`. |
| `npm ERR! EACCES ... '/.npm'` | Node container runs as uid 1000 with no home folder. | `args '-e HOME=/tmp'` on the docker agent (already in the Jenkinsfile). |
| Test stage: `ENOENT ... package.json` | Wrong folder, or `reuseNode true` missing so the workspace is not shared. | Check `dir(...)` path and `reuseNode true`. |
| Scan log `'Jenkinsfile' not found` | File not on that branch, or named `jenkinsfile`/`Jenkinsfile.txt`. | Exact name `Jenkinsfile`, repo root. Windows Explorer may hide `.txt`. |
| Validate in Lab 5 fails / `401 Bad credentials` | Wrong token, expired, or stored as "Secret text". | Use **Username with password**, regenerate the token. |
| `Could not resolve host: github.com` inside Jenkins | Docker Desktop DNS / VPN issue. | `docker exec jenkins curl -I https://github.com`; restart Docker Desktop; disconnect VPN. |
| `denied: permission_denied: write_package` on push | Fine-grained token used for GHCR, or missing `write:packages`. | Classic token with `write:packages` in the `ghcr` credential. |
| `invalid reference format: repository name must be lowercase` | Upper-case letters in the image name. | `REG = 'ghcr.io/hirushasipsara'` (all lowercase). |
| Groovy `MissingPropertyException: No such property: TAG` | Used `"${TAG}"` before it was set, or outside `env`. | Set it as `env.TAG` in the Tag stage; in `sh '''…'''` use `$TAG`. |
| `Warning: A secret was passed to "sh" using Groovy String interpolation` | Double quotes around a command using a credential. | Use single quotes so the shell expands the variable. |
| A mounted file (like `.trivyignore`) is empty inside the Trivy container | `-v $WORKSPACE/...` is resolved on the PC, where `/var/jenkins_home/...` does not exist (it is a Docker volume). | Use `--volumes-from jenkins` instead of the file mount, and point Trivy at `$WORKSPACE/.trivyignore`. |
| `pollSCM` never fires | The Jenkinsfile with `triggers` hasn't run yet on that branch. | Run one build (Scan Now), then polling starts. |
| `/bin/sh^M: bad interpreter` or `$'\r': command not found` | Windows line endings in a shell script. | Add `.gitattributes` with `*.sh text eol=lf` and `Jenkinsfile text eol=lf`. |
| Disk fills up over days | Every build leaves images. | `docker image prune -f` now and then; on Day 13 add cleanup to `post`. |

---

## Interview questions you can now answer

1. What is the difference between the Jenkins controller and an agent? Why not run builds on the controller in production?
2. Declarative vs scripted pipeline: which did you use, and why?
3. How does a multibranch pipeline decide which branches to build?
4. Why polling and not a webhook in your setup? What would you change in a company?
5. How does your pipeline handle secrets? Why single quotes?
6. Why tag images with the git SHA and not `latest`?
7. What does mounting `docker.sock` give Jenkins, and what is the safer alternative?
8. What does your Trivy gate block, what does it let through (`--ignore-unfixed`), and why?
9. What happened to Trivy in March 2026, and how does pinning protect you?
10. Where does Jenkins keep its state and how do you back it up?

## What comes next

- **Day 3:** kind cluster and the first Kubernetes manifests, using the images from GHCR.
- **Day 7:** the GitOps repo; a `Bump GitOps tag` stage using the `gitops-deploy-key` SSH
  credential and `ci/bump-tag.sh`.
- **Day 13:** hardening: a separate build agent instead of the built-in node, image cleanup in
  `post`, Jenkins Configuration as Code (JCasC) so even credentials and jobs are code.
