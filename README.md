# Debian relationship atlas

A package planner says a library is missing, yet the same index works after reformatting. Which part of the planner should you test first?

Start with [the whitespace exercise](skills/padding/SKILL.md). Try a matching requirement, then an impossible version. Finally switch the field to [Conflicts](skills/conflicts/SKILL.md). A parser that drops a relation can both report a missing package and let an incompatible pair through.

This repository pairs small, searchable explanations with [synthetic package facts](test/cases.json) and a [reference check](test/oracle.mjs). The examples require no package installation or access to a real package database. The portable Knolo image can be checked independently of the Debian evaluation.

## Compare your planner

[Open the comparison tool](https://jinzy1999.github.io/debrel-atlas/) or save [the standalone HTML file](docs/index.html) and open it offline. It includes the test inputs, checked reference table, five query receipts and the image. Input stays in memory. Choose **Download test inputs**, run your planner on the supplied fields and paste its output. The file contains synthetic package records and no expected results.

The [example](report/sample.json) includes three different failure modes. In WS04, a wrong match leads to a consistent but wrong decision. In NEG02 the match is correct and the decision is reversed. In VER02 the two errors cancel out, so checking only the final decision would miss a defect. Expand a case to compare neighboring inputs and download the relevant Knolo receipt.

The same comparison works from the command line with Node 22 or newer and no npm install.

```sh
node report/cli.mjs report/sample.json
node --test test/compare.mjs test/report.mjs
node report/build.mjs --check
```

The first command intentionally exits 1. Replace the example path with your file or use `-` to read JSON on standard input. Submit one row per ID. A missing row is unchecked. A submitted `unknown` is a real three-valued result.

```json
{"format":"debrel-results-v1","results":[{"id":"WS04","match":"yes","decision":"met"}]}
```

| Exit | Meaning |
|---:|---|
| 0 | All 32 cases agree |
| 1 | At least one difference |
| 2 | Rows supplied agree but coverage is incomplete |
| 3 | Invalid input or inconsistent reference |

`matchDiff` and `decisionDiff` compare each output with the native reference. `policyDiff` separately checks whether the decision follows from the **submitted** match under this closed fixture. For these examples, only `yes` satisfies a requirement or triggers a prohibition. Inspect the attached package facts and controls before diagnosing a cause.

The tool compares against saved evidence. Use the replay instructions below to verify the original bytes and rerun the native checks. A related note can use different synthetic package names. Its receipt establishes retrieval of that note. The three Multi-Arch probes have no corresponding note and show no receipt.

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
