# FairRide LK documentation

Everything about how FairRide LK is built, shipped and run. The app is small on purpose;
these docs show the DevOps work around it, step by step, with the reasons behind each choice.

> FairRide LK is [Meetthage Hirusha Sipsara Silva](https://github.com/HirushaSipsara)'s own idea.
> Open source under the [MIT License](../LICENSE).

| Document | What it covers |
| --- | --- |
| [Architecture overview](architecture.md) | The target system on one page: diagram, components, CI/CD and GitOps flow. Renders on GitHub. |
| [Architecture guide (HTML)](architecture.html) | The full illustrated guide: cluster layout, request flow, secrets, probes, monitoring, infrastructure layers, repo layout and the 14-day plan. Download it and open it in a browser. |
| [Build log](build-log.md) | What was built each day, how to check it works, and what went wrong. |
| [Decisions](decisions/) | Architecture decision records (ADRs): one short file per important choice. |
| [Runbooks](runbooks/) | Step-by-step guides for running the system: deploy, roll back, rotate secrets, restore Postgres. |
| [Guides](guides/) | Learning guides with hands-on labs, one per topic. Start with [Jenkins from zero: Days 1 and 2](guides/jenkins-days-1-2.md) and the illustrated [Day 1](guides/jenkins-day1-guide.pdf) and [Day 2](guides/jenkins-day2-guide.pdf) PDF guides. |

## How these docs are kept

- Every DevOps step adds or updates docs in the same commit as the code.
- A new tool or a choice between options gets an ADR in `decisions/` (copy `decisions/0000-template.md`).
- Anything someone has to do by hand gets a runbook in `runbooks/`.
- The build log gets one entry per day: what was done, how it was checked, links to evidence (pipeline runs, screenshots in `docs/images/`).
- The architecture overview and the HTML guide are updated when the design changes, and say what changed.
