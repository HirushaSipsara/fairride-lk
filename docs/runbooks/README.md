# Runbooks

Step-by-step guides for operating FairRide LK. Each runbook is written when the step it covers is built.

| Runbook | Written on |
| --- | --- |
| Run the app locally with Docker Compose (see the main README) | Done |
| [Start, upgrade, back up and restore Jenkins](jenkins.md) | Day 1 |
| [Create the kind cluster and deploy](kind.md) | Day 3 |
| Deploy a new version and promote dev to prod | Day 7 |
| Roll back a bad release | Day 7 |
| Read the Grafana dashboard and respond to alerts | Day 9 |
| Rotate `ADMIN_TOKEN`, `INTERNAL_TOKEN` and the Postgres password | Day 7 |
| Build the VM cluster from scratch (Terraform + Ansible) | Day 11 |
| Back up and restore Postgres | Day 13 |

Each runbook has: when to use it, what you need, the steps, how to check it worked, and how to undo it.
