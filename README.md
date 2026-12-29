# Debian relationship atlas

A package planner says a library is missing, yet the same index works after reformatting. Which part of the planner should you test first?

Start with [the whitespace exercise](skills/padding/SKILL.md). Try a matching requirement, then an impossible version. Finally switch the field to [Conflicts](skills/conflicts/SKILL.md). A parser that drops a relation can both report a missing package and let an incompatible pair through.

This repository pairs small, searchable explanations with [synthetic package facts](test/cases.json) and a [reference check](test/oracle.mjs). The examples require no package installation or access to a real package database. The portable Knolo image can be checked independently of the Debian evaluation.

| Symptom | Search key | Cases |
| --- | --- | --- |
| A formatting change breaks equality | [spacepin](skills/padding/SKILL.md) | WS |
| A known conflict disappears | [inverseedge](skills/conflicts/SKILL.md) | NEG |
| A fallback wins but another group is missing | [branchchoice](skills/alternatives/SKILL.md) | ALT |
| A release candidate outranks a release | [versionrace](skills/versionorder/SKILL.md) | VER |
| A feature takes its provider's version | [virtualoffer](skills/provides/SKILL.md) | VIR |

## Reproduce

Run the manual **Replay Debian fixtures** workflow on a public fork, or follow the commands below in a disposable Debian Bookworm environment with Node 22, npm, dpkg and libdpkg-perl. Only npm needs network access. The workflow runs the tests as an unprivileged user in a network-disabled container.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node test/oracle.mjs
node replay.mjs build fresh
node replay.mjs verify fresh
```

Choose a new directory name for each build. The client uses separate temporary publisher and receiver homes. It builds from just the five SKILL.md files, copies the image and policy, pins the receiver mount, and makes five searches over MCP stdio. Every top hit must contain its key. It exports the receipts, verifies each, compares citations against the image and bundle digests and checks that a deliberately mismatched pin fails.

The Debian check evaluates the listed facts on amd64. Its raw three-valued results are retained. In this closed set, only an explicit match counts. A match satisfies a positive field and triggers a negative field. Multi-Arch probes (MA) are supplemental. These are field decisions, not full installation plans or recommendations about package removal.

The Knolo receipts check query integrity against an image. They cannot establish that the prose is true. The separate native checks exercise the decision rules with small counterexamples.

## Sources and reuse

[Debian Policy, chapter 7](https://www.debian.org/doc/debian-policy/ch-relationships.html) · [Dpkg::Deps](https://manpages.debian.org/bookworm/libdpkg-perl/Dpkg::Deps.3perl.en.html) · [Knolo mount guide](https://github.com/HiveForensics-AI/knolo-core/blob/50a6d51b3c8643b0fef813cbe51a7b185613d23f/docs/guides/pack-share-mount.md)

Original notes, fixtures and tools created with OpenAI Codex. Licensed under [Apache-2.0](LICENSE). External tools retain their respective licenses.

## Inspect the published evidence

[Native reference table](proof/oracle.txt) · [MCP top hits](proof/search.json) · [Image pin](proof/pin.json) · [Example receipt](proof/padding.receipt.json) · [Verification](proof/padding.verify.txt) · [Citation](proof/padding.cite.json)

The image and receipt files in [proof/](proof/) were built by [this run](https://github.com/jinzy1999/debrel-atlas/actions/runs/52641354296). Replay the shipped bytes with the commands below after the locked install above. Fresh builds can have different timestamps or receipt identifiers. Keep each set of files together.

```sh
node replay.mjs verify proof
node_modules/.bin/knolo receipt verify proof/padding.receipt.json --pack proof/skills.v5
node_modules/.bin/knolo receipt cite proof/padding.receipt.json --pack proof/skills.v5
```

For a quick sanity check, compare WS04 and NEG02 in the reference table. Both match the same padded equality. The first satisfies a requirement, while the second activates a prohibition. WS06 shows why simply dropping the version constraint would be incorrect.
