# human-signals.blood

[![CI](https://github.com/alexxuyang/human-signals.blood/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/alexxuyang/human-signals.blood/actions/workflows/ci.yml)

[简体中文](README.zh-CN.md) · [License](LICENSE) · [Data notice](NOTICE)

Explain Unix signals in English and Chinese in Blood tests, CLI tools and CI reports. The package reads static tables, needs no host capabilities and never sends or intercepts signals. Tested with Blood 0.0.25.

## Local use

Place `app` and `human-signals.blood` side by side. Set the parent `workspace.blood` to `Workspace { members: ["app", "human-signals.blood"] }` and add `Dep { name: "human_signals" }` to the app's dependencies. Run `blood test` with this test in the app's source directory.

```blood
namespace app

test "diagnose a failed process" {
    let killed = human_signals.by_number_for(.Linux, 9) ?? fail std.Malformed { at: 0 }
    assert killed.name == "SIGKILL"
    assert killed.zh == "强制终止"
    assert human_signals.from_exit(.Code(137)) is .None
    let guess = human_signals.shell_hint_for(.Linux, 137) ?? fail std.Malformed { at: 0 }
    assert guess.name == "SIGKILL"
}
```

## API

- `by_name("term")` accepts surrounding whitespace, mixed case and an optional SIG prefix. `by_number(15)` returns the canonical name. Unknown inputs return `.None`.
- `by_name_for(.Linux, "USR1")` and `by_number_for(.MacOs, 10)` select a profile explicitly. The default is the compilation target. Profiles cover Linux x86-64/arm64 with glibc numbering and macOS. Other targets return `.None`.
- `from_signal(s)` accepts a watched `std.sys.Signal`. `from_exit(output.status)` accepts only an actual `std.sys.Exit.Signal`. `shell_hint(code)` and `shell_hint_for(os, code)` suggest a possible Bash-style 128 + N interpretation. A normal exit can use the same code. SIGKILL alone cannot identify an out-of-memory condition.
- Fields follow [human-signals 8.0.1](https://www.npmjs.com/package/human-signals/v/8.0.1) with an additional `zh` translation. The fields `name`, `number`, `description`, `action`, `standard`, `forced` and `supported` describe the npm catalog. In particular, `supported` indicates a Node signal constant. The catalog retains fallback names and numbers including SIGRT1–SIGRT31 (34–64) on both profiles. Shell hints and actual exits exclude those numbers on macOS.

## Verification

Node is optional for development. CI checks Linux x64, Linux ARM64 and macOS ARM64 against native Node constants and a fixture for the other profile. Windows x64 tests explicit profiles and verifies that native lookups return `.None`. All four runners check a real child exit. Unix runners also check signal termination. Run from the library root.

```sh
blood check
blood lint
blood test
blood test --release
tmp=$(mktemp -d)
npm install --prefix "$tmp" --ignore-scripts --no-audit --no-fund human-signals@8.0.1
node tools/compare.mjs "$tmp/node_modules/human-signals"
```

Use `node tools/generate.mjs "$tmp/node_modules/human-signals"` to regenerate the checked-in catalog.
