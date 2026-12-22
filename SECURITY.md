# Security policy

## Reporting a vulnerability

Email **adam@cavalry.sg**. Do not open a public issue for a security report.

Include the affected skill or script, what an attacker gains, and a reproduction if you have one. Expect an acknowledgement within five working days.

## Why this matters here

This repository publishes the `astack` plugin through `.claude-plugin/marketplace.json`. Anything on `main` runs on the machine of everyone who installs it, with their Claude Code or Codex permissions. The agents it sets up then run unattended with chat, source code and cloud credentials. Treat `main` as a distribution point, not a document store.

In scope:

- a skill or script that reads, writes or transmits outside the user's project without that being its stated purpose;
- the setup form server accepting answers from anywhere other than its own page, or listening beyond `127.0.0.1`;
- prompt or file content that could redirect an agent into an action the user did not ask for;
- a skill step that would put a secret into chat, a file in the repo, or a command line;
- anything that widens what the plugin can reach on the host.

Out of scope: vulnerabilities in Claude Code, Codex or Hermes themselves. Report those to their maintainers. Problems in the agents repo itself belong to [astack-template-base](https://github.com/Cavalry-Collective/astack-template-base/blob/main/SECURITY.md).

## What runs on every change

`.github/workflows/security.yml` runs these scans on every pull request, on every push to `main`, and weekly. The `Security gates` job fails unless all three report success, so a scan that is skipped or cancelled blocks the merge in the same way a failing one does.

| Scan | Tool | What it enforces |
|---|---|---|
| Static analysis | CodeQL, `security-and-quality` suite | Injection, path traversal, and unsafe DOM construction in the form server and the form. Findings land in the repository's Security tab. |
| Secret scan | Gitleaks | No credential in any commit. It reads the full history, not the working tree, because anything ever committed is compromised. |
| Workflow audit | zizmor | The workflows themselves: token permissions, credential persistence, and untrusted input reaching a `run` block. |

**OpenSSF Scorecard** runs from `.github/workflows/scorecard.yml`, weekly and on `main`. It rates the repository rather than the code (branch protection, pinned actions, token permissions) and publishes the score the README badge reads.

Two rules keep those gates meaningful:

- Fix a finding rather than silencing it. A suppression carries a comment saying why it cannot be fixed, next to the line it applies to.
- Actions are pinned by commit SHA with the version in a trailing comment. A tag moves, and a moved tag runs code nobody reviewed. Dependabot proposes the bumps weekly.

## Supported versions

`main` only. There are no maintained release branches.
