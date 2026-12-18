# Our own Jenkins image: official LTS + Docker CLI + plugins.
FROM jenkins/jenkins:2.580.3-lts-jdk21

# Installing packages needs root, for this step only.
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl gnupg \
 && install -m 0755 -d /etc/apt/keyrings \
 && curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
      > /etc/apt/sources.list.d/docker.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends docker-ce-cli docker-buildx-plugin \
 && rm -rf /var/lib/apt/lists/*

# Back to the normal user: Jenkins itself never runs as root.
USER jenkins

# Plugins as code (dependencies are installed too).
RUN jenkins-plugin-cli --plugins \
    workflow-aggregator \
    git \
    github-branch-source \
    docker-workflow \
    credentials-binding \
    ssh-agent \
    pipeline-graph-view \
    timestamper
