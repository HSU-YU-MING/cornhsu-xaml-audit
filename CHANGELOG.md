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
- **The scenario list has a schema** — [`schemas/scenario.schema.json`](schemas/scenario.schema.json),
  `scenarioFormatVersion` 1, with a reader (`node scripts/scenario.mjs <file>`). §1.2 has always said
  policy lives in version control rather than in the recording, but until now the file it lives in had
  only prose behind it: each of the four consumers hand-picked the keys it wanted, and a misspelled
  policy key was silently ignored in every one of them.

  - ⚠ **Validating against the schema is not sufficient, and that is not laziness.** None of the five
    validators (this one and the four hand-written C# copies) implements `additionalProperties` or
    `patternProperties`, and the keys of `controls` and `samples` are arbitrary — control ids and
    sample filenames. So those two sections' shapes, and the rejection of unknown keys, are checked in
    code. A keyword written into a schema here does not fail; it does nothing.
  - ⚠ **The version field is required from the first version, deliberately.** An optional version field
    is one no consumer can rely on, and a consumer that cannot recognise a version misreads the file
    instead of refusing it.
  - ⚠ **A misspelled policy key is an input error, not an absent field.** Erring strict is not harmless
    here: a reviewer approved an exemption and the gate fires anyway, which is a false alarm nobody can
    turn off — and that kind of gate gets switched off (constitution 4).

- **`controls[id].textContrast`** in the scenario list: `required`, `non-text`, `exempt-inactive`,
  `exempt-decorative` or `exempt-logotype`, defaulting — absent file, absent control or absent field —
  to `required`, so no omission can open a gate.

  This fills the hole XamlContrast has had no way to talk about in the measured entry. That entry gets
  pixels and a control id, so unlike the static entry it cannot tell an icon glyph from text, cannot see
  a disabled-state trigger, and cannot see a suppression comment: **the exemptions the static entry
  honours have nowhere to be written.** Measured on two real apps, 37 and 20 pairs per project are
  exempt today through disabled-state triggers alone, and every one of those becomes a hard fail when
  the same screen is graded through the measured entry.

  - ⚠ **The three exemptions are deliberately not collapsed into one `exempt`.** The action is
    identical — do nothing — but the credibility is not, and pull-request review is the only thing
    enforcing any of this. `exempt-logotype` on a brand wordmark is believable; `exempt-decorative` on
    a button label should be stopped.
  - ⚠ **The same key is `false` in the screen data**, alongside `policy`, `ellipsisAllowed` and
    `singleLine`. Policy that can be written into the recording lets the thing being measured switch
    off its own gate. There is a test in each direction.
  - ⚠ **The XamlKeys half is deliberately not done.** "May this key be absent?" has no field in this
    version, and that is not an oversight. That tool's own rule is that a measured lookup failure has
    exactly one level, and a fallback value on screen is not a mitigation — adding an exemption field
    from upstream would overrule it. No corpus project and no sample needs one. **No field without
    evidence** (constitution 3). The four-tool work list had this paired with the contrast field as
    "the same blocker"; that was wrong.

- **`text.availableHeight`** (optional) in the screen format: the real vertical counterpart of
  `actualWidth` — the intersection of the ancestors' bounds, measured upward. The measured entry cannot
  judge anything vertical without it. Corpus: of 3824 elements with `TextWrapping=Wrap`, only 91 take
  their height bound from the element's own declaration, while 582 take it from a fixed-height grid row
  in the same file. A producer that cannot establish it omits the field; **a consumer that needs it and
  does not find it must say so rather than fall back to `actualHeight`**, which is the text's own height
  and would always read as "it fits".

### Changed
- **The schema now carries `description` on the text width and height fields**, which had none.
  `actualWidth` and `actualHeight` look like a symmetric pair and are not: `actualWidth` is how wide the
  text can actually be seen (the ancestors' intersection — not the element's own width, which can
  overflow, and not the slot the layout gave it, which is the panel's width), while `actualHeight` is
  the laid-out height of the text itself, so `lineCount` × line height equals it by identity. Both
  producers needed a paragraph of comment to get this right, the first got it wrong twice, and the
  second's comment records that "five of the eight cases happen to agree, so getting it wrong is
  invisible". A field whose name misleads has to say so where it is read.
- **One JSON Schema keyword interpreter, not two** (`matchesIn` in `scripts/screen.mjs`): the scenario
  reader takes the schema as a parameter rather than carrying a copy. A second copy would drift, and the
  half that drifted would go on reporting "valid".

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
