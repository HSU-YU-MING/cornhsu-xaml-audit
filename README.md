# XAML audit

**Four static checks for WPF XAML in one GitHub Action. Nothing is launched, one PR comment.**

[繁體中文](README.zh-Hant.md)

On self-hosted runners, make Node.js 18 or later or `jq` available on `PATH` for report validation. The [screen data and matrix guide](docs/screen-data-and-matrix.md) describes the cross-platform draft.

```yaml
permissions:
  contents: read
  pull-requests: write      # the PR comment
  # security-events: write  # only for sarif: true

steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  - uses: HSU-YU-MING/cornhsu-xaml-audit@v0.10.0
    with:
      root: src
```

| Tool | Asks | Version |
|---|---|---|
| [XamlContrast](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast) | can you **see** it (color contrast) | 2.8.0 |
| [XamlKeys](https://github.com/HSU-YU-MING/cornhsu-xamlkeys) | can it be **found** (resource keys) | 0.9.0 |
| [XamlFit](https://github.com/HSU-YU-MING/cornhsu-xamlfit) | does it **fit** (translated text) | 0.20.0 |
| [XamlA11y](https://github.com/HSU-YU-MING/cornhsu-xamla11y) | can you **reach** it (keyboard, screen reader) | 0.10.0 |

This repository checks nothing itself: it runs the four tools' own actions, at the versions above, and puts their reports
into one comment. Pinning a tag of this action pins all four. Each tool marks its findings on the lines, and every one of them
runs even when an earlier one failed. The job fails at the end when any of them did.


## Which frameworks each tool reads

All four scan both `.xaml` and `.axaml`, so an Avalonia project never comes back as "0 XAML files" — which
would read exactly like "you pointed me at the wrong folder". What differs is what happens next.

| Tool | Reads | Reads, part of it audited | Found, named, not audited |
|---|---|---|---|
| [XamlContrast](https://github.com/HSU-YU-MING/cornhsu-xamlcontrast) | WPF, WinUI/UWP, Avalonia, .NET MAUI | — | Xamarin.Forms |
| [XamlKeys](https://github.com/HSU-YU-MING/cornhsu-xamlkeys) | WPF, WinUI/UWP, Avalonia, Xamarin.Forms, .NET MAUI | — | — |
| [XamlFit](https://github.com/HSU-YU-MING/cornhsu-xamlfit) | WPF, WinUI 3 (the project file references the Windows App SDK), UWP (system styles, or WinUI 2.7 / 2.8 merged in App.xaml; other WinUI 2 versions are named, not audited), Avalonia (FluentTheme, SimpleTheme, SemiTheme, once its default font is declared; SemiTheme only with Inter) | — | .NET MAUI, Xamarin.Forms |
| [XamlA11y](https://github.com/HSU-YU-MING/cornhsu-xamla11y) | WPF, WinUI/UWP, Avalonia (under the themes it measured), .NET MAUI (measured on Windows) | — | Xamarin.Forms |

**"Named, not audited" is a result, not a gap in the report.** Those files are listed one by one, so that
"we did not look at this" can never be mistaken for "we looked and it was fine".

**The middle column is the honest third answer** for a tool that audits a framework with only some of
its rule groups: listing those files as "named, not audited" would claim *less* than was measured, and
listing them under "Reads" would claim more. Nobody sits there now. XamlA11y's WinUI sat there until 0.4.0
and its Avalonia after that, while only its four name groups ran on Avalonia files. Now every one of its
groups was measured against a real window of each framework and runs on its files, with two limits the
tool states itself: Avalonia files are judged, and count toward the share it analyses, only under the themes
it measured (a file under another theme is listed as not judged, never as passed), and .NET MAUI was measured on Windows only, so those files count toward
the share it analyses only when the nearest project file targets Windows. A project that is entirely one of
those frameworks no longer comes back exit 3 for what it is — only, like any project, when too little of it
can be judged (`--min-coverage`, default 60%). `xamla11y rules` says what runs on each framework; that list
is computed by the tool, so it is the one to trust.

The spread is not uneven effort. **XamlKeys reads all five** because a resource key is resolved by rules it can
read out of the XAML itself — no window, no layout, no pixels. The others each depend on something measured
against the real framework, one framework at a time: XamlContrast on how a dialect resolves styles and themes,
XamlFit on chrome sizes and font metrics, XamlA11y on UI Automation and what a screen reader actually says. Claiming a framework without
measuring it is worse than not supporting it.

Two of those are decided rather than pending. **XamlContrast audits one dialect per run** — the dialect with
more files wins, a tie goes to WPF, and `"dialect"` in its config settles a mixed repository. **XamlFit will
not add .NET MAUI at all**: the same XAML measures differently per platform there, so "does this text fit" has
no single answer to give.

Each tool's own `--rules` prints this for that tool, with its reasoning.

## An existing project

Every tool has problems to report on its first run. Write a baseline for each, commit the files, and only new problems fail:

```bash
dotnet tool install -g Cornhsu.XamlContrast --version 2.8.0 && xamlcontrast src --write-baseline contrast-baseline.json
dotnet tool install -g Cornhsu.XamlKeys --version 0.9.0      && xamlkeys src --write-baseline keys-baseline.json
dotnet tool install -g Cornhsu.XamlFit --version 0.20.0      && xamlfit check src --write-baseline fit-baseline.json
dotnet tool install -g Cornhsu.XamlA11y --version 0.10.0      && xamla11y audit src --write-baseline a11y-baseline.json
```

XamlFit measures with your font metrics, so its line works once those are in place (next section); give it the
same `--resx` as `fit-resx` if you set that input. Until then, leave its line and `fit-baseline` out.

```yaml
    with:
      root: src
      contrast-baseline: contrast-baseline.json
      keys-baseline: keys-baseline.json
      fit-baseline: fit-baseline.json
      a11y-baseline: a11y-baseline.json
```

## XamlFit needs font metrics

It measures text with the widths of your fonts. Until they are there it is **left out, and the report says so**:
run `xamlfit fonts export` once and commit the file ([what may be committed](https://github.com/HSU-YU-MING/cornhsu-xamlfit#readme))
next to `root` (or name it in `"metrics"` in `xamlfit.config.json`), or use a Windows runner and `fit-export-fonts: "Segoe UI"`.
A `xamlfit.config.json` that names no metrics file does not count. With `tools: contrast, keys, fit, a11y` it always runs.

## Inputs

| Input | Default | |
|---|---|---|
| `root` | `.` | folder to scan |
| `working-directory` | `.` | the paths are relative to it |
| `tools` | `auto` | `auto`, or a list of `contrast`, `keys`, `fit`, `a11y` |
| `fail-on` | each tool's own | `fail` or `warn`, for all of them. Left empty, XamlContrast and XamlKeys take `failOn` from their config file (else `warn` and `fail`); XamlFit and XamlA11y have no such setting and use `fail` |
| `contrast-baseline`, `keys-baseline`, `fit-baseline`, `a11y-baseline` | | committed baseline files |
| `fit-resx`, `fit-metrics` | its config file (`resx`, `metrics`); for metrics, else `xamlfit.fonts.json(.gz)` in `root` or `working-directory` | XamlFit's translations and font metrics |
| `fit-export-fonts` | | Windows runners only: font families to export and measure with, instead of a committed metrics file |
| `comment` | `true` | one PR comment, updated in place |
| `upload-report` | `true` | one artifact per tool |
| `sarif` | `false` | upload to code scanning |
| `share-stats` | `true` | XamlContrast's anonymous statistics ([what is sent](https://stats.cornhsu.com/)); the others send nothing |
| `artifact-prefix` | | set it when the action runs more than once in a workflow run |

Everything else is set in each tool's own config file, side by side in `root`: `xamlcontrast.config.json`,
`xamlkeys.config.json`, `xamlfit.config.json`, `xamla11y.config.json`.

The job fails when a tool found problems, when one saw too little to be trusted (its exit code 3), when one stopped
before its report, and when none ran. The table in the comment says which: each row is labelled from that tool's
own exit code (PASS, FAIL, or NOT TRUSTWORTHY for exit 3), followed by the counts from its report.

Using one tool alone, or different versions of them: call their own actions
(linked in the table above) directly. Moving from four actions to this one: the four old PR comments are not updated any more; code scanning alerts carry on if the workflow and job keep their names and `artifact-prefix` is left empty (a prefix becomes part of each tool's code scanning category, so its alerts start over).

## Which events to run it on

Run it on `pull_request` (or `push`). Do not run it on `pull_request_target`, or on `workflow_run` with the pull
request's code checked out: those events run with the job's token and secrets while the pull request's files sit in
the workspace. On `pull_request` the author of the pull request can already change the workflow itself, so nothing
is gained. Up to 0.6.0 this was a direct hole: the four tools' own actions installed each tool with
`dotnet tool install` inside the checked-out workspace, so a `nuget.config` or `global.json` in the pull request
could decide which package got installed. Since 0.7.0 the pinned tools install from an empty folder under
`$RUNNER_TEMP`.

## License

MIT
