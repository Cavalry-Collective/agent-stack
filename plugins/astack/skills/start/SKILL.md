---
name: start
description: Set up a team of Hermes agents from Agent Stack's template, step by step. Creates the agents repo from astack-template-base if there is none, opens a local form for the project, the deployment mode, each agent (a role first, then its defaults: mission, playbooks, tools, tasks, chat), then writes the files, checks they render, provisions the host with Terraform after the user approves, and guides secrets and model sign-in until the agents answer. Use when the user invokes /astack:start or $astack:start, or wants to set up agents, add or change an agent, choose a deployment mode, or deploy the agent host.
---

# Start

Turns a repo made from
[astack-template-base](https://github.com/Cavalry-Collective/astack-template-base)
into a working fleet. Each stage ends with a check. Do not move on until it passes.

```
repo ─► form ─► files ─► render check ─► infrastructure ─► secrets + sign-in ─► agents answer
```

`SKILL` below is the directory holding this file. `REPO` is the agents repo.
Run every `tools/py`, `setup/apply.py` and `terraform` command from `REPO`.

## 0 · Find or create the agents repo

| The current directory | Do this |
|---|---|
| has `runtime/host/agents-sync` | `REPO` is this directory. |
| is any other repo, or empty | Ask for a name (default `<project>-agents`) and an owner from `gh api user` and its organisations. Then create the repo from the template and use the clone as `REPO`. |

```bash
gh repo create <owner>/<name> --template Cavalry-Collective/astack-template-base --private --clone
```

Without `gh`, or if the user wants no GitHub repo yet:
`git clone --depth 1 https://github.com/Cavalry-Collective/astack-template-base <name>`,
then `rm -rf <name>/.git && git -C <name> init -q`. Stage 3 needs a GitHub
repo before the host can boot; create it then.

Read `REPO/CLAUDE.md` before stage 1. Its operating rules apply to every stage.

## 1 · Collect the answers

Look at the repo first:

| The repo has | Mode |
|---|---|
| no `project.yaml` | **new**: run the whole flow |
| `project.yaml` and agents | **change**: serve the form prefilled from `setup/choice.json`, or edit the YAML directly for a small change |

Serve the form in the background:

```bash
node "$SKILL/assets/server.mjs" --repo "$REPO" --port 7798
```

The server exits at once if `REPO` is not a copy of the template, or if its
`setup/apply.py` reads another answer `schema` than the form writes. On a schema
error, tell the user to update the plugin (`/plugin update astack`) or merge the
template's latest release into `REPO`.

In Claude Code, start the server with `run_in_background: true`. On Send,
it writes `setup/choice.json` and exits, which re-invokes you.

In Codex, the owner can opt into native monitoring for this local setup form.
Start the same command with `--codex-monitor` in a persistent shell from the
chat's project directory. Pass `--repo "$REPO"` as shown above. The Codex
Interrupt and SessionEnd hooks for Agent Stack must be trusted. Wait for
`Native setup monitor linked` before telling the user the chat can resume
automatically. When the chat receives `astack.setup_answers`, read the saved
answers from `$REPO/setup/choice.json` and continue at the answer checks below.
If monitoring is unavailable, ask the user to tell Codex to continue after Send.

Open http://localhost:7798/. The form has eight steps: project, deployment,
agent, instructions, tools, tasks, chat, confirm. The chat step sets the agent's
platform, home channel and who can reach it.

The form sets up one agent. On the agent step the user picks its role
(Product Assistant, Developer, SRE or Custom) and gets that role's defaults. To add
another agent, run the form again: `apply.py apply` writes only the agent in the
answers and leaves existing `agents/*/` in place. The instructions step shows the
sections of the agent's SOUL.md in Hermes' order, plus a preview of the whole file.
The user can edit the mission, playbooks and communication style, and add rules.
`apply.py` writes each into `agent.yaml` only when it differs from the default.

The tools step lists the services in `presets/integrations/`. The ones the role
needs are locked on; the ones the scan found are picked. For each picked service it
asks for its settings, such as the Sentry organisation, and names its token. The
agent gets the service's API, auth header, docs link and notes in SOUL.md, and
its token as a secret. To support another service, add a YAML file there with
the same fields.

Before the page shows, the server runs every check once, in parallel, and logs
each one: `apply.py catalog`, `apply.py detect`, `apply.py github` and
`apply.py repos <owner>` for the account and each organisation. It listens only
when all have answered (about 5 seconds), and the page loads everything in one
request, `/start.json`. A check that fails, such as no `gh`, leaves that part of
the form to manual entry. Restart the server to pick up changes on disk.

`detect` reads
`~/.aws/config`, the active gcloud configuration, this repo's git remote and the
chat settings of agents already in `agents/` (placeholders such as `FILL_IN_*` are
skipped). It also scans this repo and the repos next to it (or `AGENT_WORKSPACE`)
for the services they use: dependency names in `package.json`, `requirements*.txt`
and `pyproject.toml`, variable names in example env files, and config files such
as `wrangler.toml`. It never reads `.env` files. It
reads local files only, with no network and no sign-in. The form uses what it
finds to fill in the profile, region, GCP project, repo URL, GitHub
organisation, chat platform, home channel and admins, without overwriting anything already answered.

The first step asks where the agent definitions live:
- **This repo** with a GitHub remote: `deploy.repoUrl` is that remote.
- **This repo** without a remote: `deploy.repoUrl` is empty. Before stage 3,
  ask, then create a private GitHub repo, push, and set `repo_url` in the tfvars.
- **Another repo**: the form lists the owners and repos the GitHub CLI can see
  (from the startup checks). The host runs everything from that repo
  (`runtime/`, `presets/`, `skills/`, `scripts/`, `plugins/` and `agents/`), so it
  must be a full copy of astack-template-base, not just the agent files.
  - With `deploy.createRepo: true` the user asked for a new repo: say so in chat,
    create it private with `gh repo create <owner>/<name> --private`, and push
    `REPO` to it.
  - For an existing repo, check it has `runtime/host/agents-sync`. If it does not,
    it is not a copy of the template: say so, and offer to copy the template in
    on a new branch.

  Then work in a git worktree of that repo, on a new branch, and run
  `setup/apply.py` there, so the files land in that copy. Follow that repo's own
  rules for commits and pull requests. The host deploys only its `repo_branch`
  (`main` unless set), so nothing reaches the agents until that branch is merged.

If the user is not signed in to the chosen cloud, say so before stage 3; do not
sign in for them.

If the user prefers chat, ask the same questions in plain words and write the
same JSON yourself. Ask in terms of outcomes: "who may give this agent work?",
not "what is the allow-list?". The shape is in `$SKILL/assets/index.html` (`choice()`), plus `"schema": 1`.

Questions the form cannot answer for them, so ask when missing:
- Chat ids, when a chat answer below cannot be resolved.
- Which GitHub organisation the agents may touch.
- Who receives budget alerts.

### Resolve the chat answers

The chat step takes free text. Each agent has one block per chat platform under
`chats.slack` and `chats.telegram`. Their `homeChannel`, `allowedUsers`,
`adminUsers` and `freeResponseChannels`, and `project.ownerMention`, may hold
IDs, `#channel` names, `@names`, email addresses, or a sentence such as
"everyone in #eng except contractors". An empty `allowedUsers` means everyone:
the whole Slack workspace, or everyone in the Telegram home group. Before you
write any file, turn each one into platform IDs:

- Slack: channel IDs (`C…` or `G…`) and member IDs (`U…` or `W…`). Look names
  up in Slack if a Slack tool is connected; otherwise ask the user for the IDs.
- Telegram: the group ID (`-100…`) and numeric user IDs. Ask the user; the bot
  `@userinfobot` shows them.
- A sentence: work out the people or channels it means, and show the user the
  list you made from it.
- `project.ownerMention` becomes `<@U…>` for the first admin on Slack, or empty.

Ask the user only when a name matches more than one person or channel, or none.
Write the IDs back into `setup/choice.json`, comma-separated, then go on.
Never write a name or a sentence into `agent.yaml`.

### Resolve the task answers

The tasks step also takes plain words.

- A task `schedule` that is not a 5-field cron expression is plain words, such
  as "weekdays at 9am". Turn it into cron in the project's timezone (the form's
  Timezone field), which is what Hermes runs it in. If the words name another
  timezone, convert to the project's. An empty `schedule` keeps the
  preset's default.
- A custom job holds only `prompt`: what it should do, and when. Split it into
  a `name` (lowercase letters, digits and dashes, unique among the agent's
  tasks), a cron `schedule` in the project's timezone, and the `prompt` the agent runs, without
  the timing words.

Show the user each schedule in plain words with its cron, and each job's name.
Ask only when the timing is unclear. Write the results back into
`setup/choice.json`, then go on. `render.py` refuses a schedule that is not cron.

## 2 · Write the files

```bash
tools/py setup/apply.py apply setup/choice.json
```

This writes `project.yaml`, `agents/<name>/agent.yaml` and
`deploy/<mode>/terraform.tfvars`, deletes the deployment modes that were not
chosen (adoption is deletion), runs the render check and prints the secrets each
agent needs. Show the user the deleted folders and the written files.

Then read each `agents/<name>/agent.yaml` back to the user in plain words: what
the agent is for, who may instruct it, what it may write, and when each task
runs in their time zone. Adjust the YAML directly for small changes.

**Check:** `tools/py runtime/render.py --check` prints `ok <name>` for every
agent, and `tools/py -m unittest discover -s tests` passes.

## 3 · Provision the host

Stop and ask before every `terraform apply`. It creates billable resources.

AWS (`deploy/aws-docker/`):

```bash
cd deploy/aws-docker
./bootstrap-state <bucket> <region> [profile]   # once per account
cp backend.hcl.example backend.hcl              # fill in bucket and region
terraform init -backend-config=backend.hcl
terraform plan -out tfplan                      # show the user the plan summary
terraform apply tfplan                          # only after the user says yes
```

GCP (`deploy/gcp-docker/`) is the same with a GCS bucket.

Before the first boot can finish, the repo must exist on GitHub and the host
needs its read-only deploy key:

```bash
ssh-keygen -t ed25519 -N '' -C '<name>-agents host' -f /tmp/agents_deploy_key
gh repo deploy-key add /tmp/agents_deploy_key.pub --repo <org>/<repo> --title '<name>-agents host'
# AWS
aws ssm put-parameter --profile <profile> --region <region> --type SecureString --overwrite --name '<prefix>/shared/REPO_DEPLOY_KEY' --value "file:///tmp/agents_deploy_key"
# GCP
gcloud secrets versions add <prefix>shared-repo-deploy-key --project <project> --data-file=/tmp/agents_deploy_key
rm /tmp/agents_deploy_key /tmp/agents_deploy_key.pub
```

**Check:** connect with the `connect` output and run
`sudo tail -n 20 /var/log/agents-sync.log`. It shows the image build and either
`deployed` or a missing secret.

## 4 · Secrets and model sign-in

`tools/py setup/apply.py secrets` lists every secret with the command to set it.
The user runs those commands; never ask them to paste a secret into the chat.
Never echo a secret value.

Credential guidance to give the user:
- **GitHub (`GH_PAT`)**: a fine-grained token on a machine account, limited to
  the organisation's repos. Developer and SRE: Contents and Pull requests write,
  Checks and Commit statuses read (to see CI). Product Assistant filing GitHub
  Issues: Issues write. Nothing else. Protect each default branch so the token cannot push to it.
- **Sentry (`SENTRY_AUTH_TOKEN`)**, only if the agent has the Sentry tool: a read-only token (`org:read`,
  `project:read`, `event:read`).
- **Slack (`SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`)**: one Slack app per agent.
  Create it from `setup/slack-app-manifest.yaml` (replace `AGENT_NAME`): it sets
  Socket Mode, the bot scopes, the `message.*` events and the approval buttons,
  and leaves `app_mention` off (it double-delivers in shared channels). Then
  generate an app-level token with `connections:write` (`SLACK_APP_TOKEN`),
  install the app (`SLACK_BOT_TOKEN`), and invite the bot to its home channel
  with `/invite @<name>`: a bot not in the channel receives nothing from it.
- **Agents that hand work to each other** (two or more on one Slack workspace):
  once each app exists, copy each bot's member ID (its Slack profile → ⋮ → Copy
  member ID). In each agent's `agent.yaml`, list the others under
  `access.platforms.slack.peers`, for example `peers: [{id: U0ABC123, name: SRE}]`.
  Only those bots can then hand the agent work. Telegram bots cannot see each
  other's messages, so on Telegram agents hand work to people only.

Model sign-in (Codex) is a device-code login, one per agent, on the host:

```bash
sudo hx <agent> auth add openai-codex --type oauth --no-browser --label <account email>
sudo hx <agent> auth list openai-codex
```

Each login must be a different OpenAI account; two logins to one account share
one quota. Never copy `auth.json` between hosts: refresh tokens rotate on use.

**Check:** within 5 minutes of the last secret, `agents-sync.log` shows
`<agent>: deployed`, and `sudo grep -h 'connected' /opt/agents/data/<agent>/logs/agent.log | tail -3`
shows the chat platform connected.

## 5 · Prove each agent

For each agent, ask the user to send it a greeting from an allowed account, then
from an account that is not allowed. The first gets an answer; the second gets
nothing. Then run one task on demand:

```bash
sudo hx <agent> cron list
sudo hx <agent> cron run <job id>
```

A manual run uses up the next scheduled slot of that task; say so.

Finish with a summary: the agents and what each does, the tasks and their times
in the user's time zone, the monthly cost estimate, and anything still open.

## Changing agents later

In `REPO`, edit `agents/<name>/agent.yaml`, run `tools/py runtime/render.py --check`,
commit and push. The host redeploys the changed agent within 5 minutes. To add
an agent, run `/astack:start` again from `REPO`; it opens the form with the earlier answers.

If the change adds a secret (a new agent, tool or chat platform), set its value
with the command `tools/py setup/apply.py secrets` prints. On GCP the secret must
exist first: Terraform creates it from `secret_names`. So run
`tools/py setup/apply.py apply setup/choice.json` (it refreshes `secret_names` in
`terraform.tfvars`), then `terraform plan` and, after the user approves,
`terraform apply`, then set the value. Until then the host logs
"required secret could not be fetched" and keeps that agent's last good deploy.
