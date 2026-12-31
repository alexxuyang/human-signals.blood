# human-signals.blood

[![CI](https://github.com/alexxuyang/human-signals.blood/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/alexxuyang/human-signals.blood/actions/workflows/ci.yml)
[![Benchmark](https://github.com/alexxuyang/human-signals.blood/actions/workflows/benchmark.yml/badge.svg?branch=main)](https://github.com/alexxuyang/human-signals.blood/actions/workflows/benchmark.yml)

[简体中文](README.zh-CN.md) · [License](LICENSE) · [Data notice](NOTICE)

Explain Unix and Windows signals in English and Chinese in Blood tests, CLI tools and CI reports. The package reads static tables, has no runtime dependencies, needs no host capabilities and never sends or intercepts signals. Tested with Blood 0.0.28.

Cross-platform CI and weekly benchmarks use Blood 0.0.28. Select `compare_025` when running Benchmark manually to compare with 0.0.25 on the same Linux x64 runner.

## Local use

From the workspace root, check out the tagged source.

```sh
git clone --branch v0.1.0 --depth 1 https://github.com/alexxuyang/human-signals.blood.git
```

Place `app` and `human-signals.blood` side by side. Set the parent `workspace.blood` to `Workspace { members: ["app", "human-signals.blood"] }` and add `Dep { name: "human_signals" }` to the app's dependencies. Run `blood test` with this test in the app's source directory.

```blood
namespace app

test "diagnose a failed process" {
    let n = human_signals.number_of(" term ") ?? fail std.Malformed { at: 0 }
    let name = human_signals.name_of(n) ?? fail std.Malformed { at: 0 }
    assert n == 15 && name == "SIGTERM"

    let killed = human_signals.by_number_for(.Linux, 9) ?? fail std.Malformed { at: 0 }
    assert killed.name == "SIGKILL"
    assert killed.zh == "强制终止"
    assert human_signals.from_exit(.Code(137)) is .None
    let guess = human_signals.shell_hint_for(.Linux, 137) ?? fail std.Malformed { at: 0 }
    assert guess.name == "SIGKILL"
}
```

## API

- `by_name("term")` accepts surrounding whitespace, mixed case and an optional SIG prefix. `by_number(15)` returns a full `Signal` record with its canonical name. Unknown inputs return `.None`.
- `by_name_for(.Linux, "USR1")` and `by_number_for(.MacOs, 10)` select a profile explicitly. The default is the compilation target. Profiles cover Linux x86-64/arm64 with glibc numbering, macOS and Windows. Other targets return `.None`.
- `from_signal(s)` accepts a watched `std.sys.Signal`. `from_exit(output.status)` accepts only an actual `std.sys.Exit.Signal`. `shell_hint(code)` and `shell_hint_for(os, code)` suggest a possible Bash-style 128 + N interpretation. A normal exit can use the same code. SIGKILL alone cannot identify an out-of-memory condition.
- Fields follow [human-signals 8.0.1](https://www.npmjs.com/package/human-signals/v/8.0.1) with an additional `zh` translation. The fields `name`, `number`, `description`, `action`, `standard`, `forced` and `supported` describe the npm catalog. In particular, `supported` indicates a Node signal constant. The catalog retains fallback names and numbers including SIGRT1–SIGRT31 (34–64) on all three profiles. Shell hints and actual exits exclude those numbers on macOS.
- When you only need one field, use `number_of("term")` → `.Some(15)` or `name_of(15)` → `.Some("SIGTERM")`. Both follow the native catalog, including aliases and fallback entries. Unknown inputs return `.None`. See [benchmarks](#benchmarks).

## Windows

- `by_number_for(.Windows, 21)` resolves to SIGBREAK and 22 to SIGABRT. Node constants include compatibility names such as SIGKILL. Their presence does not imply Windows can deliver them.
- `from_windows_crt(n)` decodes [Microsoft C runtime signals](https://learn.microsoft.com/en-us/cpp/c-runtime-library/signal-constants). Legacy 6 maps to SIGABRT (22) here, while the npm catalog keeps 6 as an unsupported SIGIOT fallback. On Windows, `from_exit` accepts only explicit signal statuses with CRT numbers. Ordinary exit codes stay opaque and shell hints return `.None`.
- `from_windows_control(event)` follows [Blood’s console mapping](https://github.com/anomalyco/blood/blob/v0.0.28/std/sys/pal/win/signals.blood). Ctrl+C (0) maps to SIGINT, Ctrl+Break (1) to SIGBREAK, close (2) and shutdown (6) to SIGTERM, logoff (5) to SIGHUP. On Windows, `from_signal(.Quit)` represents Ctrl+Break. Unknown events return `.None`.

## Benchmarks

On an Apple M1 Max (macOS ARM64), `number_of` took **3.70 ns** and `name_of` took **1.33 ns**. Use `by_number` when you also need the description or default action. Returning the full record took **5.00 ns**, slower than reading the name alone in npm or Rust.

Median ns per operation across 66 batches in two runs. Lower is better.

| Operation | Blood 0.0.25 | [npm human-signals 8.0.1](https://www.npmjs.com/package/human-signals/v/8.0.1) | [Rust nix 0.31.4](https://docs.rs/nix/0.31.4/nix/sys/signal/enum.Signal.html) |
|---|---:|---:|---:|
| Canonical name → record (`by_name`) | 7.83 | 14.82 | 8.61 |
| Number → record (`by_number`) | 5.00 | 2.51 | 2.04 |
| Normalize and look up (`by_name`) | 17.05 | 85.90 | 65.52 |
| Unknown name (`by_name`) | 5.14 | 18.04 | 16.07 |
| Out-of-range number (`by_number`) | 0.47 | 3.45 | 2.03 |
| Read description by number (`by_number`) | 5.02 | 7.57 | — |
| Name → number (`number_of`) | 3.70 | 14.82 | 8.61 |
| Number → name (`name_of`) | 1.33 | 2.51 | 2.04 |

Blood and Rust 1.82.0 used release builds. Node.js 24.19.0 ran the npm package. These hot loops use fixed inputs and exclude startup and imports. Normalization includes trimming, uppercasing and adding a missing `SIG` prefix, including the JS and Rust adapter code. The last two rows reuse the first two npm and Rust measurements. nix has no matching description field.

[Reproduction steps](benchmarks/README.md) · [Raw run 1](benchmarks/optimized1.json) · [Raw run 2](benchmarks/optimized2.json) · [Weekly Linux x64 runs](https://github.com/alexxuyang/human-signals.blood/actions/workflows/benchmark.yml)

## Verification

CI compares 393 records across seven npm fields on Linux x64/ARM64, macOS ARM64 and Windows x64. Each runner uses native Node constants and fixtures for the other two profiles. All check real child exits. Unix also checks signal termination and Windows checks CRT numbers against Python's signal constants. Node is optional for development. Run from the library root.

```sh
blood check
blood lint
blood test
blood test --release
python3 tools/check_process.py
tmp=$(mktemp -d)
npm install --prefix "$tmp" --ignore-scripts --no-audit --no-fund human-signals@8.0.1
node tools/compare.mjs "$tmp/node_modules/human-signals"
```

Use `node tools/generate.mjs "$tmp/node_modules/human-signals"` to regenerate the checked-in catalog.

## License

[MIT](LICENSE) covers the original code. The adapted signal data retains its [Apache-2.0 license](tools/LICENSE.human-signals). See [NOTICE](NOTICE).
