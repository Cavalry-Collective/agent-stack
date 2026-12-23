# Changelog

What changed in each release of Agent Stack, newest first. Versions follow
[semantic versioning](https://semver.org). Full notes for each release are on
the [releases page](https://github.com/Cavalry-Collective/agent-stack/releases).

The version in `plugins/astack/.claude-plugin/plugin.json` is what your host
compares against to decide an update is available. See the release checklist in
[`CONTRIBUTING.md`](CONTRIBUTING.md).

## 0.2.0 — 2026-12-23

- The local setup form can wake the Codex chat that opened it when you send your answers. Enable native monitoring and trust the Agent Stack lifecycle hooks to use it.

## 0.1.0 — 2026-12-23

The first release.

**Added**

- **Start (`/astack:start`).** Sets up a team of Hermes agents with opinionated defaults. It creates your agents repo from [astack-template-base](https://github.com/Cavalry-Collective/astack-template-base) and opens a local form. You choose a role for each agent, such as Developer or SRE, and the form fills in its instructions, tools, scheduled tasks and chat settings. The skill then writes the files, checks they render, provisions one small AWS or GCP VM after you approve the Terraform plan, and guides you through secrets and model sign-in.
- **Schema check.** The form stamps a `schema` number on its answers. The form server refuses a repo whose `setup/apply.py` reads another schema, so the plugin and the template cannot drift apart silently.
