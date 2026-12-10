# Changelog

This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Release notes for whoever ships this — delete this section at release time

`bump.sh` turns the heading above into the version number, so anything left here ships as if it
described the release. These two notes do not.

- **Bump with `--minor`.** On a self-hosted runner without Node.js 18+ or `jq` the action now
  reports every tool as `report not validated` and exits 1, where 0.1.2 would have passed. That is
  a new requirement on the runner, not a patch.
- **No tool version moved yet.** Everything below is this repository's own work. The cross-platform
  round in the four tools is merged but unreleased, so `scripts/bump.sh` has to run once each of
  them ships, and the versions it writes belong in the same release as this section.

### Added
- **A shared screen data format** — [`schemas/screen.schema.json`](schemas/screen.schema.json),
  `screenFormatVersion` 1, with a reader (`node scripts/screen.mjs <file>`), seven synthetic samples
  and an answer card (`samples/screens/expectations.json`). It is what a running app exports about
  what it actually drew: clipping, line counts, focus, accessibility names, which resource a lookup
  really resolved to, and measured colours. The four tools read a byte-identical copy of the schema,
  so it lives here and only here.

  Three decisions in it are worth reading before using it:

  - **`requiredWidth` is always "how wide this string would be unwrapped and unclipped"** (spelled
    out 2026-12-09, after the two producers each handed in a different number — 97.49 for the single
    line, 60.88 for the longest wrapped line, and both readings were defensible). The wrapped answer
    depends on how wide the layout happened to be, so comparing it against `actualWidth` is always
    near-equal and decides nothing.
  - **A producer may measure only part of a screen** (§1.9). A control needs `id`, then at least one
    measured section; each tool answers "not measured" for the sections it did not get. Requiring all
    four sections would mean the first producer has to finish all four jobs before it can hand in a
    single byte.
  - **Measured colours go in `colourMeasurement`** (§1.10), which carries the value *inside itself*,
    so "it was measured" and "there is a colour here" are the same fact, guaranteed by the format
    rather than by a producer behaving well. `backgroundNotUniform`, `runsDisagree` and
    `readFailed` have **nowhere to put a colour**: a consumer treats them as unresolved and names the
    sampling box, not as a pass and not as a finding. `backgroundFromTextHiddenCapture` is required
    and must be `true` — sampling at the edge of drawn text picks up the anti-aliased blend, which is
    neither colour and makes dark-on-light look better than it is.

  The older `control.foreground`/`control.background` pair stays for the existing samples only.
  It accepts `#RRGGBBAA`, so a consumer receiving it **cannot tell whether it was composited** —
  compositing twice and not compositing both produce a plausible, wrong ratio. Grading from that
  pair is always unresolved.
- **An optional keyboard `operation` trace** on the same screen data, sharing its `fingerprint`,
  `runId` and format version. `complete` means the whole planned sequence was collected and every
  recorded wait condition was met; anything missing is `incomplete` with the collected steps kept.
  A complete trace can record a *confirmed* failure to act.
- **Cross-platform aggregation** — `node scripts/matrix.mjs manifest <platform> <results> <evidence>`
  per platform job, then `node scripts/matrix.mjs aggregate <expected> <artifacts> <summary>` in one
  last job. Exit 0 in scope, 1 for a violation or a missing measurement, 2 for an input error.
  The expected combinations live in version control, not in the export: if the exporter named the
  required nodes, leaving one out would be enough to pass the reachability check. `policy`,
  `requiredControls`, `requiredNodes` and `requiredRules` are **rejected by name** inside screen
  data for the same reason — unknown fields are deliberately ignored, so an undefined name is one an
  exporter can still smuggle in and someone will eventually read.

  ⚠ `download-artifact` only gives each artifact its own subdirectory when **two or more** match the
  pattern; with one match it puts the contents flat under `path`. One platform reporting is exactly
  the case this gate most needs to get right, so the aggregator accepts both layouts — a flat
  artifact states its own identity from its `manifest.json`, and the run, app, format-version and
  tool-fingerprint checks are unchanged.
- **`CLAUDE.md` and `AGENTS.md`** (byte-identical; this repository never had either).
- **A CI job that exercises the artifact handover** on Windows and macOS runners with fixture data.

### Changed
- **The action validates a structured report, not just the Markdown.** Each tool must leave a
  `<tool>-report.json` that parses as `{"findings": [...]}`; the Markdown is now only the
  human-readable table. Validation needs Node.js 18+ or `jq` on `PATH` — present on GitHub-hosted
  runners, possibly not on a self-hosted one.

  ⚠ **"I could not read the report" is reported separately from "it produced no report"**
  (`report not validated (install Node.js 18+ or jq on this runner)`). Folding them together sends
  the user to that tool's log, where it ran perfectly well; the thing to actually fix is the runner.
- `plan.sh` also clears a previous call's `*-report.json`, so one job's second invocation cannot
  have its comment pick up the first one's report.
- `scripts/bump.sh` folds an `[Unreleased]` section into the version it creates instead of inserting
  a heading underneath it, which would have left this section stranded above the new release.

### Fixed
- **`expectations.json` claimed verdicts no consumer could reach.** Both were found by writing a real
  consumer against the table, which is the whole point of writing one: what the spec says and what an
  implementation can compute only diverge visibly when someone actually reads it.

  - `text-contrast` said `pass`/`rule-violation` for five samples that carry **no**
    `colourMeasurement` — the table predates §1.10, when the only colours were the uncomposited
    pair. They are `missing-measurement` now, and `tests/matrix.mjs` rejects any expectation other
    than `missing-measurement` when the section a rule reads is absent.
  - `text-fits` said `pass` for `pass`, `operation-complete` and `operation-interrupted`, and
    **neither path reaches that answer**: those samples' `text.requiredWidth` is a hand-written
    `146`, XamlFit does not take a producer's number on trust and re-measures (real Segoe UI gives
    **143.94**, 2.06 px out, far past its 0.5 tolerance → `measurement-disagrees`, exit 3), and with
    no font metrics at all it is `unverified-fit`, 0 decided, exit 3 again. Also
    `missing-measurement` now.

    ⚠ The section is **not** missing here, so the structural check above cannot see this one; what
    holds it is XamlFit's own pair of cases. And ⚠ **`violation.json` must not follow**: its
    `rule-violation` rests on `text.clipped: true`, an **observed fact** that needs no re-measuring.
    "The exporter says it does not fit" and "the exporter says it fits" are not the same kind of
    statement — the second one the consumer has to confirm itself. That is constitution rule 2
    (never conflate "the tool did not look" with "the tool looked and it is fine") showing up in the
    data.

### Docs
- **What finalises the format no longer hangs on a tool nobody has.** 0.1.2's §1.8 bound it to
  `ui_snap_hook`, a first-generation exporter that is not on this machine. Any independently written
  exporter that **can export from a WPF project itself** counts — the "against the static findings"
  check needs one app's static results, and only a WPF project has those. An exporter that can only
  export from another UI technology counts as a *third* producer: it proves the format was not shaped
  by one UI technology, which is a different guarantee and does not substitute for this one.
- **The second producer arrived** (XamlFit's `prototype/CorpusRender`, a different repository
  written at a different time for a different purpose), and all four acceptance checks were run on
  fixed cases *and* on a real app. Two things only the real app showed, both now settled: `id` is a
  control's `x:Name`, so a project that wants a control in its scenario list has to name it (61
  controls in Cornea, 32 unnamed → unnameable; both producers now count and print that number,
  with template-generated controls as a stated exception), and the static side judges text positions
  while the recording's unit is a control with an id (sixth named category,
  `not-a-control-in-the-recording`).
- **The acceptance check is no longer "the same finding count as the static scan"** (that wording was
  withdrawn 2026-12-09). The second entry point exists *because* the two disagree — ZeroCel: 757
  pairs all passing statically, 2.66:1 in the running app — and taken literally, a producer that
  simply copied the static answers would pass perfectly. It is now "every disagreement lands in a
  named category, and nothing is unclassified".
- **Finalisation freezes the format; it does not hold up a release.** `screenFormatVersion` is
  `const 1` in all four validators — setting it to 2 was measured on 2026-12-09 to make all four
  refuse with exit 2 — so a format they do not recognise cannot be misread.

## [0.1.2] - 2026-11-25

A shorter description, so the action can be listed in the GitHub Marketplace. It runs the same tools as 0.1.1.

## [0.1.1] - 2026-11-25

XamlContrast 1.11.1: with a baseline, its row in the comment counts what is new instead of saying `PASS · 1 fail`.

## [0.1.0] - 2026-11-25

First version: XamlContrast 1.11.0, XamlKeys 0.4.1, XamlFit 0.13.1 and XamlA11y 0.1.0 in one action, one PR comment.
