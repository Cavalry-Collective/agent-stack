## What this changes

<!-- What the change does, and why. A reviewer should not have to read the diff to find out. -->

## How it was tested

<!--
Installing the plugin from this branch and driving the skill end to end in a
real project. A skill that has only been read is untested. Say which host you
drove it on.
-->

## Checklist

- [ ] Installed the plugin from this branch and drove the affected skill end to end.
- [ ] Nothing writes outside the user's project, and nothing transmits anywhere, unless that is the skill's stated purpose.
- [ ] No secret reaches chat, a file in the repo, or a command line.
- [ ] Changed the shape of the setup answers, and raised `SCHEMA` here and in astack-template-base's `setup/apply.py` together.
- [ ] Added or renamed a plugin, and updated `.claude-plugin/marketplace.json` in the same commit.
- [ ] Changed something under `plugins/`, and raised `version` in both host manifests with a matching `CHANGELOG.md` entry. Merging this publishes it.
- [ ] Re-recorded the README GIF after a visible change to the form.
- [ ] Every security scan passes, and no finding was silenced instead of fixed.
- [ ] Added a step that uses an action, and pinned it by commit SHA with the version in a trailing comment.
