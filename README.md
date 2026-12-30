<img src="docs/assets/vstack-lockup-tile-1120.png" alt="Visual Stack" width="420">

# Agent Stack

[![CI](https://github.com/Cavalry-Collective/agent-stack/actions/workflows/ci.yml/badge.svg)](https://github.com/Cavalry-Collective/agent-stack/actions/workflows/ci.yml)
[![Security](https://github.com/Cavalry-Collective/agent-stack/actions/workflows/security.yml/badge.svg)](https://github.com/Cavalry-Collective/agent-stack/actions/workflows/security.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Cavalry-Collective/agent-stack/badge)](https://scorecard.dev/viewer/?uri=github.com/Cavalry-Collective/agent-stack)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Agent Stack is a collection of tools for setting up and running teams of [Hermes](https://hermes-agent.nousresearch.com/docs/) agents.

## Start

Set up a team of agents in minutes with opinionated defaults.

<img src="docs/assets/setup-demo.gif" alt="Setup form demo for a project called acme. The form detects the project name, timezone and AWS profile. The user keeps every default, selects the Developer role, sets a Slack home channel and reaches the Confirm page." width="720">

Choose a role, such as Developer or SRE, and the setup form automatically populates the agent's instructions, tools, scheduled tasks and chat settings. You can customise any of these before confirming. Every agent starts with least-privilege access, shared guardrails and daily health checks. These defaults are based on two agent fleets already running in production.

Start creates your agents repo from [astack-template-base](https://github.com/Cavalry-Collective/astack-template-base). Each agent is defined in a YAML file. Push a change, and the host automatically redeploys within five minutes. All agents run on a single small AWS or GCP VM.

## Get started

Install Agent Stack (`astack`) from the Cavalry Collective marketplace hosted in the [Visual Stack repository](https://github.com/Cavalry-Collective/visual-stack). Agent Stack and Visual Stack are separate plugins in this marketplace.

### Claude Code

Add the marketplace and install Agent Stack in Claude Code. If you already have the marketplace, run `/plugin marketplace update cavalry-collective` in place of the first command.

```text
/plugin marketplace add Cavalry-Collective/visual-stack
/plugin install astack@cavalry-collective
```

Then run Start in an empty folder, or in an agents repo you already have:

```text
/astack:start
```

### Codex<sup>1</sup>

Add the marketplace and install Agent Stack in your terminal. If you already have the marketplace, run `codex plugin marketplace upgrade cavalry-collective` in place of the first command.

```text
codex plugin marketplace add Cavalry-Collective/visual-stack
codex plugin add astack@cavalry-collective
```

Then run Start:

```text
$astack:start
```

<sup>1</sup> Codex support is experimental. Ask for native monitoring and trust the Agent Stack Interrupt and SessionEnd hooks to resume the same chat when you press Send. If monitoring is unavailable, ask Codex to continue after sending the form.

### Standalone marketplace

You can also add `Cavalry-Collective/agent-stack` as the marketplace and install `astack@agent-stack` using the commands for your host above.

## Requirements

- A current version of Claude Code or Codex
- A supported Node.js LTS release
- Git, and the GitHub CLI signed in to the account that will own the agents repo
- An AWS or GCP account, and a ChatGPT account for each agent's model sign-in
- A local web browser

## Security

Installing this plugin runs its code on your machine, and the agents it sets up run unattended with real credentials. Every change to `main` passes static analysis, a secret scan over the whole history and a workflow audit before it lands. The badges above report the last run. [SECURITY.md](SECURITY.md) says what each gate enforces and how to report a vulnerability.

## Contribute

Agent Stack is open source and under active development. Expect rough edges and breaking changes.

- [Report an idea or bug](https://github.com/Cavalry-Collective/agent-stack/issues)
- [Read the contribution guide](CONTRIBUTING.md)
- [Report a security issue](SECURITY.md)
