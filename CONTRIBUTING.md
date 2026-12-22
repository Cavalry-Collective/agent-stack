# Contributing

Agent Stack sets up agents that run unattended with real credentials. Treat a change to a skill's wording as seriously as a change to its code.

## Before you open a PR

- Read [`CLAUDE.md`](CLAUDE.md).
- Work on a short-lived branch off `main` and open a PR. All changes to `main` require a PR.
- Keep examples generic. Use placeholders such as `acme`, `@sam` and `example.com`. Never commit a secret, a real chat ID or an internal hostname, even in a test.
- A change to the agents repo itself (roles, tasks, the renderer, the host, Terraform) belongs in [astack-template-base](https://github.com/Cavalry-Collective/astack-template-base).

## Testing a change

CI runs the start flow against the template's `main`. Run the same locally, with a checkout of astack-template-base beside this one:

```bash
TEMPLATE=../astack-template-base node plugins/astack/skills/start/tests/start.mjs
claude plugin validate . --strict
claude plugin validate ./plugins/astack --strict
```

Then install the plugin from your branch and run `/astack:start` end to end in an empty folder. Stop before `terraform apply`. A skill that has only been read is untested.

If the shape of the setup answers changes, raise `SCHEMA` in `plugins/astack/skills/start/assets/server.mjs` and in the template's `setup/apply.py` together, and release both.

After any visible change to the form, re-record the README GIF. The recorder runs the real form against a throwaway copy of the template with a made-up home folder, so it shows nothing from your machine:

```bash
npm i --no-save playwright && npx playwright install chromium    # once
TEMPLATE=../astack-template-base node docs/demo/record-setup.mjs # writes docs/assets/setup-demo.gif
```

## Passing the security gates

CI also runs the scans in [SECURITY.md](SECURITY.md). Every scan must pass before a PR can merge. Two can be run before you push:

```bash
gitleaks git --no-banner --redact --verbose
uvx zizmor@1.29.0 .github/workflows/
```

Pin each action by commit SHA with the version in a trailing comment:

```bash
gh api repos/<owner>/<action>/commits/<tag> --jq .sha
```

## Cutting a release

Merging to `main` is the release. Any PR that changes something under `plugins/` must raise `version` in both `plugins/astack/.claude-plugin/plugin.json` and `plugins/astack/.codex-plugin/plugin.json`, and add a matching entry at the top of [`CHANGELOG.md`](CHANGELOG.md), headed `## X.Y.Z — YYYY-MM-DD`. CI fails the PR otherwise. The entry is published as the release notes.

MAJOR for a breaking change to a skill name or the answer schema. MINOR for new behaviour. PATCH for a fix.

`.github/workflows/release.yml` tags `main` and publishes the release. Do not create tags or releases by hand.

## Reporting problems

- For bugs or ideas, open an issue.
- For anything you would prefer not to discuss publicly, email **adam@cavalry.sg**.
- For security concerns, follow [SECURITY.md](SECURITY.md) instead.
