# CLAUDE.md

Guidance for Claude Code in this repository.

## What this is

Agent Stack is a Claude Code and Codex plugin marketplace for tools that set up
and run teams of Hermes agents. One plugin, `astack`, lives in `plugins/astack/`.
Its first tool is `start` (`/astack:start`).

The agents repo a user ends up with is made from a separate GitHub template,
[astack-template-base](https://github.com/Cavalry-Collective/astack-template-base).
This repo holds the tools; that one holds what runs on the host.

## Layout

- `.claude-plugin/marketplace.json`: the `agent-stack` marketplace.
- `plugins/astack/.claude-plugin/plugin.json` and `.codex-plugin/plugin.json`:
  one identity, two hosts. Both declare the same `version`; CI checks it.
- `plugins/astack/skills/start/`: the skill, the setup form (`assets/index.html`)
  and its server (`assets/server.mjs --repo <agents repo>`).
- `plugins/astack/experimental/`: tools that are not ready to install.
- `docs/demo/`: the README GIF recorder.

## The contract with the template

The form ships here; `setup/apply.py` ships in the template. They exchange JSON
only: the `apply.py catalog|detect|github|repos` output and the answers in
`setup/choice.json`. Both sides declare `SCHEMA`. The server refuses a repo whose
`catalog` reports another schema, stamps its own on the answers, and `apply.py`
refuses answers of another schema. Change the shape only by raising `SCHEMA` on
both sides and releasing both.

## Rules

- Never push to `main`. Open a PR; a person merges it.
- A change under `plugins/` raises `version` in both manifests and adds a
  `CHANGELOG.md` entry. Merging publishes it.
- The form server listens on `127.0.0.1` only and accepts answers only from its
  own page. Keep it that way.
- Never put a secret in chat, a file in the repo, or a command line. The skill
  prints commands that read secrets from stdin.
- Stop and ask before every `terraform apply`.

## Commands

```bash
TEMPLATE=../astack-template-base node plugins/astack/skills/start/tests/start.mjs
claude plugin validate . --strict && claude plugin validate ./plugins/astack --strict
TEMPLATE=../astack-template-base node docs/demo/record-setup.mjs
```
