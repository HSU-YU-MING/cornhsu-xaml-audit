# Changelog

This project follows [Semantic Versioning](https://semver.org/).

## [0.10.0] - 2026-12-28

- [XamlContrast 2.8.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.8.0).
- [XamlA11y 0.10.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.10.0).
- [XamlFit 0.20.0](https://github.com/HSU-YU-MING/cornhsu-xamlfit/releases/tag/v0.20.0).

### What changes for an Action user
Only the screen-data entry (`--screen`) changes; static scans give the same findings and exit codes as 0.9.0.
- **A screen that was exit 3 can now be exit 0 or 1.** XamlFit re-measures each run of `resolvedFontRuns` with the
  font that drew it (symbols filled in by a fallback font used to fail the cross-check), measures every
  `continuation` line and takes the widest, and leaves controls with no text out of its judged share.
  XamlContrast leaves controls with no text and no colour measurement out of coverage and counts them on their own
  line. Controls the scenario list names stay in, and so does a record that measures no text at all.
- **XamlA11y: a names-only scenario no longer needs a keyboard trace.** When the scenario list's
  `requiredRules.XamlA11y` names no keyboard rule, a recording without a complete keyboard sequence is judged on
  names only and says the keyboard was not judged (`summary.keyboardNotRequired` in JSON). Without
  `requiredRules` it is as strict as before.

### Shared screen format
- Rule 1.4 now says what `requiredWidth` is for text with written line breaks (`continuation`): the widest of those
  lines, not the first and not their sum. The schema is unchanged; XamlFit measured only the first line.

## [0.9.0] - 2026-12-28

- [XamlA11y 0.9.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.9.0).
- [XamlFit 0.19.0](https://github.com/HSU-YU-MING/cornhsu-xamlfit/releases/tag/v0.19.0).
- [XamlKeys 0.9.0](https://github.com/HSU-YU-MING/cornhsu-xamlkeys/releases/tag/v0.9.0).
- [XamlContrast 2.7.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.7.0).

### What changes for an Action user
- **Screen data written with a whole number as `700.0` or `4e2` no longer crashes XamlContrast or XamlFit.** The shared
  format allows any JSON number with an integer value; `fontWeight` (and in XamlFit `lineCount` and
  `resolvedFontRuns[].utf16Length`) were read with an integer-only call, so such a file stopped the tool with an
  exception instead of exit 2. Static scans are unchanged.
- **None of the four tools lets the runner enter `working-directory` before the link check any more.** The Run step
  used to say `working-directory:`, so the runner moved into that folder before the script that checks it for
  links had a say. Each tool now starts from the workspace and enters the folder itself, after the check; a folder
  it cannot enter is an error annotation and exit 2, like a link. Verdicts and reports are unchanged.
- XamlContrast: `--screen` also writes `--html`. Nothing in the static audit changed.

### Shared screen format
- `combination.platform` also takes `linux`. An Avalonia app runs there, and an exporter that measured it had no
  way to say so. The matrix reads its platform names from the schema, so a Linux platform job is accepted as well.
- A control can carry `enabled` (format rule 1.12): `false` when it was disabled at run time. XamlContrast skips the
  contrast of such a control and always prints how many it skipped; a missing `enabled` means enabled. It is an
  observation, not a policy, so it does not count as the one measurement a control must carry, and `textContrast`
  stays a scenario-list setting. Every consumer keeps a byte-identical copy of the schema.

## [0.8.0] - 2026-12-26

- [XamlA11y 0.8.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.8.0).
- [XamlFit 0.18.0](https://github.com/HSU-YU-MING/cornhsu-xamlfit/releases/tag/v0.18.0).
- [XamlKeys 0.8.0](https://github.com/HSU-YU-MING/cornhsu-xamlkeys/releases/tag/v0.8.0).
- [XamlContrast 2.6.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.6.0).

### Upgrading
- **The four tools come from the 2026-12-26 attack-surface analysis: the branch being scanned can no longer use a
  symbolic link, a junction or its own config file to make the run read files outside the repository.** A setup
  that relied on one of those shapes used to pass and now exits 2 with a reason on stderr; none of the documented
  examples has them. Read each tool's own Upgrading — the links above go to them. The ones an Action user meets:
  - an input file named in the workflow (`contrast-baseline`, `keys-baseline`, `fit-baseline`, `a11y-baseline`,
    `fit-metrics`) that goes through a link inside the checkout, the scan root or `working-directory`;
  - a `working-directory` that goes through a link inside the checkout (XamlContrast: an error annotation, and the
    contrast row fails with exit 2);
  - an `xamlfit.config.json` in the checkout whose `metrics` or `resx` points outside it. Give such a file with
    `fit-metrics` / `fit-resx` instead: those are written in the workflow, which the pull request cannot change;
  - an XamlKeys `externalDictionaries` entry inside a folder the config excludes.

## [0.7.0] - 2026-12-26

- [XamlA11y 0.7.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.7.0).
- [XamlFit 0.17.0](https://github.com/HSU-YU-MING/cornhsu-xamlfit/releases/tag/v0.17.0).
- [XamlKeys 0.7.0](https://github.com/HSU-YU-MING/cornhsu-xamlkeys/releases/tag/v0.7.0).
- [XamlContrast 2.5.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.5.0).

### Upgrading
- **The four tools come from their 2026-12-24 audit and 2026-12-25 security scan, and most fixes change an exit
  code: runs that used to pass without having looked now say so.** A project that was green can turn 3 (result not
  trustworthy) or 2 (a config, baseline or scenario list the tool cannot use), each with a reason on stderr. For
  example: XamlContrast 2.5.0 and XamlFit 0.17.0 exit 3 when most of the XAML cannot be parsed; XamlFit also when a
  `.resx`/`.resw` cannot be read; XamlKeys 0.7.0 refuses a broken baseline (exit 2) instead of treating it as empty.
  Read each tool's own Upgrading — the links above go to them.
- **Each tool's action installs it from an empty folder under `$RUNNER_TEMP`** (security). The install used to run in
  the checked-out workspace, so a pull request's `nuget.config` or `global.json` could decide which package was
  installed. A private feed that a repository's own `nuget.config` supplied for the tools must now be configured at
  the user level on the runner.
- **XamlA11y 0.7.0: a baseline for `--screen` recordings is keyed by the whole combination** (platform, language,
  theme, state, translation mode, scale, size). A 0.6 baseline is refused with exit 2 and a reason; rewrite it once
  with `--write-baseline`.
- **`tools: auto` no longer runs XamlFit just because `xamlfit.config.json` exists.** It runs when there are
  font metrics to measure with, as the README always said: a metrics file next to `root` or in `working-directory`,
  a config that names one in `"metrics"`, or the `fit-metrics`/`fit-export-fonts` input. A config without
  `"metrics"` used to start XamlFit, which then failed for want of metrics — a red row with no note saying why.
  Such a project now shows `XamlFit | not run: no font metrics …`, like one with no config. `tools:` with an
  explicit list is unchanged.
- **Shared formats (`schemas/`): two things that were accepted are now refused (exit 2).** Neither changes a
  version number: the screen format is still a draft, and both close a contradiction rather than add a rule.
  - **A scenario name must use the same characters as `combination.scenario` in the screen data**
    (`^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$`). The list used to accept any name without a line break, so a list
    named in Chinese or with emoji passed — and every recording made under it was then an input error. The
    message now says why.
  - **A control whose only measurement is an empty `resourceLookups` is refused**, as rule 1.9 always said
    (a control must carry at least one measurement). An empty array still means "watched, none reached" and is
    accepted next to another section.
- The four tools carry byte-for-byte copies of these files; their drift gates go red until the copies are
  updated, by design.

### Fixed
- `fail-on` (action.yml and both READMEs) says what each tool really does when it is left empty: XamlContrast and
  XamlKeys read `failOn` from their config file; XamlFit and XamlA11y have no such setting and use `fail`. It used
  to say "the config files" for all four. The input table no longer gives `fit-export-fonts` a config-file default
  (there is none; it is Windows-only), and `fit-metrics` names the working directory as the last place looked.
- **The PR comment's table labels each tool from its own exit code, not from line 3 of its Markdown report.**
  XamlContrast writes FAIL on that line at exit 3, so "saw too little to be trusted" and "found problems" looked
  the same in the comment, although the README says they are told apart. Each row now starts with PASS, FAIL, or
  NOT TRUSTWORTHY (exit 3), read from `exitCode` in the tool's JSON report (all four write it), followed by the
  counts from line 3 with the tool's own verdict taken off. A report whose `exitCode` is not 0 never counts as a
  pass, whatever the step's outcome. A report without `exitCode` is shown as before.
- `scripts/verify-framework-matrix.mjs` splits `WinUI/UWP` (and `WinUI／UWP`) into two frameworks, so a row that reads
  UWP in one cell and names it as not audited in another is caught; it used to see one opaque token. It also finds
  the READMEs next to itself rather than in the current folder, so `tests/run.sh` run from outside the repository
  no longer reports an extra failure.
- **`scripts/verify-pins.sh` no longer passes when what it checks is missing.** It compared only what it
  found, so a README example pinned to `@main`, an example removed altogether, or a tool's install command
  deleted left its loops with nothing to compare and it printed `ok`. Each README must now have the example, an
  install command for each of the four tools, this action pinned to the latest released tag, and every other
  action pinned to a 40-character commit SHA.
- README: the example workflow pins `actions/checkout` to a commit SHA, like every action in this repository,
  instead of the moving tag `v7`. A new section says which events to run the action on: not `pull_request_target`,
  nor `workflow_run` with the pull request's code checked out, because the four tools' actions install their tool
  inside the checked-out workspace (being fixed in the tools; this action picks it up when their pins move).
- README, "An existing project": XamlFit's baseline command and `fit-baseline` are shown with the other three,
  with the one thing it needs first (its font metrics). The text said to write a baseline for each tool and then
  gave three.
- **`scripts/scenario.mjs` no longer accepts a scenario list a reviewer's requirement silently fell out of.**
  A misspelled tool under `requiredRules` (`"XamlFIt"`) or a misspelled top-level key (`"requiredRule"`) used to
  be read as valid, and every tool reads only its own entry — so that tool's required rules simply disappeared.
  Both are now an input error (exit 2) that names the key. `controls` and `samples` must be objects (`[]`, `5`,
  `true` and `null` were accepted), and every entry of `samples` must give one of `pass`, `rule-violation`,
  `input-error`, `missing-measurement` for exactly the rules in `requiredRules`; an empty `samples` is refused,
  because every check that walks it would run zero times. The shared validator in `scripts/screen.mjs` now
  implements `"type": "object"` (the four C# copies always did). Keys taken from the file are printed
  JSON-quoted, so a line break in one cannot start a workflow command.

## [0.6.0] - 2026-12-24

- [XamlA11y 0.6.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.6.0).
- [XamlContrast 2.4.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.4.0).

### Upgrading
- **XamlContrast 2.4.0: a control with its own template that shows only its header no longer treats its body
  content as covering the header.** On a TabItem or Expander the body is drawn elsewhere, so a body that paints its
  own backdrop says nothing about where the header text sits. Since 2.3 such a header was unresolved
  (`template-painted`); it is now graded against the template layer it actually sits on — one unresolved entry may
  turn into a graded pair (and possibly a fail or warn). Its 25-project corpus did not move (the shape does not occur
  there).
- **XamlA11y 0.6.0: on WinUI and .NET MAUI, a control in a fixed-size Grid cell is no longer passed on the theme's
  minimum size.** A `<CheckBox Width="20"/>` in a 10-wide cell used to count as the theme's 120 wide and pass; hit
  tests on real windows show the cell clips it to 10 (WPF and WinUI clip to the cell, Avalonia does not, MAUI keeps
  the theme minimum from opening in a narrow cell). Such a target-size site turns from pass into not judged — no new
  findings, and not part of the resolution share. Its corpus (55 projects, three apps, seven more MAUI projects) did
  not move. WPF and Avalonia are unchanged.
- XamlKeys and XamlFit are unchanged.

## [0.5.0] - 2026-12-23

- [XamlContrast 2.3.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.3.0).

### Upgrading
- **XamlContrast 2.3.0: a control with its own template, whose content paints its own backdrop, no longer
  borrows the ancestor's backdrop for the control's own text colour.** That pair is now unresolved
  (`template-painted`) — the ancestor is covered by the template at run time. A fail or warn graded against
  the ancestor may turn into an unresolved site; its 25-project corpus moved by one site (a reason change,
  no pair, fail or warn). XamlKeys, XamlFit and XamlA11y are unchanged.

## [0.4.0] - 2026-12-23

- [XamlA11y 0.5.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.5.0).
- [XamlFit 0.16.0](https://github.com/HSU-YU-MING/cornhsu-xamlfit/releases/tag/v0.16.0).
- [XamlContrast 2.2.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.2.0).

### Upgrading
All three tools read more frameworks than before, so **a project whose files used to be named and
skipped can now get findings**: an exit 3 ("not enough was analysed") can become 0 or 1, and a 0 can
become 1.
- **XamlContrast 2.2.0 audits .NET MAUI.** A project whose XAML is mostly MAUI (or that sets
  `"dialect": "maui"`) used to resolve 0 pairs and exit 3; now it gets pairs and an exit code.
  It also reads Avalonia theme dictionaries keyed `{x:Static ThemeVariant.Dark}`: before, both themes
  were dropped and a 1.23:1 dark-theme pair passed with exit 0, so **an Avalonia project can go from
  0 to 1**. WPF and WinUI/UWP output is unchanged.
- **XamlFit 0.16.0 measures WinUI 3, UWP (system styles, or WinUI 2.7 / 2.8) and Avalonia under
  SimpleTheme and SemiTheme.** In its 55-project corpus Stylophone (UWP) went from exit 3 to 0 and
  AutoDarkMode (WinUI 3) from exit 3 to 0. About 60 positions in 12 corpus projects also moved from
  "measured" to "blocked": an element's own `Width` is now only an upper bound when what is above it
  cannot be read, so they were never measured to fit.
- **XamlA11y 0.5.0 runs all eleven rule groups on Avalonia** (FluentTheme, SimpleTheme, SemiTheme,
  FluentAvaloniaTheme, SukiTheme) **and on .NET MAUI** (measured on Windows; those files count toward
  the analysed share only when the nearest project file targets Windows). Files under a theme it did
  not measure are listed as not judged, never as passed.

### Changed
- README: the framework table catches up with the tools. XamlContrast now audits .NET MAUI
  (only Xamarin.Forms is named and skipped), XamlFit reads Avalonia once its default font is
  declared, and XamlA11y runs its four name groups on Avalonia — the middle column, because the
  other seven groups do not run there and an all-Avalonia project still comes back exit 3.
- README: XamlFit reads WinUI 3 (when the project file references the Windows App SDK); UWP is
  still named and skipped.
- README: XamlA11y moves out of the middle column. All eleven of its groups now run on Avalonia
  (under the themes it measured) and on .NET MAUI (measured on Windows; those files count only when
  the nearest project file targets Windows), so only Xamarin.Forms is named and skipped.

## [0.3.0] - 2026-12-18

- [XamlA11y 0.4.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.4.0).
- [XamlFit 0.15.0](https://github.com/HSU-YU-MING/cornhsu-xamlfit/releases/tag/v0.15.0).
- [XamlKeys 0.6.0](https://github.com/HSU-YU-MING/cornhsu-xamlkeys/releases/tag/v0.6.0).
- [XamlContrast 2.1.1](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.1.1).

### Upgrading
- **XamlA11y now audits WinUI/UWP files, so a project that has some can go from 0 to 1.** Until
  0.2.0 those files were named and skipped; from 0.4.0 every rule group runs on them, each measured
  against a real WinUI window, and they count toward the share of the project that was analysed.
  Measured over 55 public projects, one exit code moved from a verdict to a verdict — ScottPlot
  **0 → 1**, a real red: a `<NumberBox>` with a `<TextBlock>` placed next to it as a label but no
  `Header`, `AutomationProperties.Name` or `LabeledBy`, so a screen reader reads nothing.
  A project that is *entirely* WinUI is no longer exit 3 for that reason alone; with the default
  `--min-coverage` of 60% the two such projects in the corpus still are, and now the reason is the
  true one (AutoDarkMode 53.8%, Stylophone 50.0% judged). `xamla11y rules` lists what runs on WinUI.
- **XamlA11y now knows ModernWpf (ModernWpfUI 0.9.x)**, so a WPF project using it can gain findings
  its controls used to hide as "unknown". In the corpus: BililiveRecorder +7 and ModernFlyouts +2
  number boxes with no name, PowerToys +1 grid view with no name. Other ModernWpf versions are not
  judged, because 1.0 names its app-bar buttons differently from the 0.9.6 that was measured.
- **All four tools now read a prefixed root element by its declared default
  namespace** (`<ui:PhControl xmlns="https://github.com/avaloniaui" …>`). Before, such a file was
  taken for WPF — or, in XamlA11y, for WinUI. So:
  - **Findings can disappear, and the ones that go were never real.** With a baseline they show
    up as paid off; do not read that as progress.
  - **A project can go from a verdict to exit 3** when none of its files turn out to be WPF.
    In XamlA11y, ImageGlass went **1 → 3** and SukiUI **0 → 3** — the second one is the point:
    it had been reporting a pass on 219 Avalonia files.
  - **XamlContrast can gain `unresolved` entries**, because a file that used to be excluded from
    the audit is now audited. A fix that makes a number go up is still a fix.
- **Each tool's own Upgrading note applies as well** — the links above go to them.

### Fixed
- **The framework table no longer says XamlA11y does not audit WinUI — it does.** From 0.4.0 every
  one of its rule groups runs on WinUI files, measured against a real WinUI window, so WinUI/UWP is
  listed under "Reads". The middle answer, **"reads, part of it audited"**, stays in the table and is
  empty for now: a tool that runs only some groups on a framework has to say so there, because "named,
  not audited" would claim *less* than was measured — the mirror image of overclaiming.
- **The READMEs no longer copy XamlA11y's list of which groups run on WinUI**; they point at
  `xamla11y rules`, which computes it. The copy that used to be here still said "the four name
  groups" and "seven rounds, 143 probes", and listed target size as not running — after XamlA11y
  had started running it. The same three stale claims shipped in XamlA11y 0.3.0's own `rules`
  output and were fixed in 0.3.1. A count owned by another repository cannot be guarded here,
  so it is not written here.
- **`scripts/verify-framework-matrix.mjs` now guards that table** (run by `tests/run.sh`): the two
  READMEs must list the same frameworks per tool, and no framework may sit in two answers of the
  same row. A hand-written table with nothing watching it is how this drifted in the first place.

## [0.2.0] - 2026-12-15

- [XamlFit 0.14.0](https://github.com/HSU-YU-MING/cornhsu-xamlfit/releases/tag/v0.14.0).
- [XamlKeys 0.5.0](https://github.com/HSU-YU-MING/cornhsu-xamlkeys/releases/tag/v0.5.0).
- [XamlA11y 0.2.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.2.0).
- [XamlContrast 2.0.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.0.0).

### Upgrading
- **A self-hosted runner now needs Node.js 18+ and `jq`.** Without either, the action reports every
  tool as `report not validated` and exits 1, where 0.1.2 would have passed. GitHub's own hosted
  runners have both, so this only affects self-hosted ones — and it errs toward refusing to speak
  rather than toward a green light it cannot justify.
- **All four tools moved in this release**, so each one's own Upgrading note applies as well; the
  links above go to them. The two that changed what they find are
  [XamlContrast 2.0.0](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast/releases/tag/v2.0.0)
  (a major: `.axaml` is audited now, and in a repository whose majority dialect is not WPF the WPF
  files are named instead of audited — a pair count can drop) and
  [XamlA11y 0.2.0](https://github.com/HSU-YU-MING/cornhsu-xamla11y/releases/tag/v0.2.0)
  (a `mouse-only` false alarm is gone, so a `fail` can disappear from your report).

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
- **Both READMEs say which frameworks each tool reads**, in one table, with the files that are found
  and named rather than audited. The four tools each say this in their own `--rules`, but the thing
  this repository is for — running all four together — had no page that answered it, so the only way
  to learn that XamlFit names an Avalonia file while XamlContrast audits it was to run both and
  compare. The table is read off the four shipped tools' own `--rules` output, not written from
  memory, and it records the two decided cases (XamlContrast audits one dialect per run; XamlFit
  will not add .NET MAUI) so they do not read as a backlog.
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
