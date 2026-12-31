# human-signals.blood

[![CI](https://github.com/alexxuyang/human-signals.blood/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/alexxuyang/human-signals.blood/actions/workflows/ci.yml)
[![Benchmark](https://github.com/alexxuyang/human-signals.blood/actions/workflows/benchmark.yml/badge.svg?branch=main)](https://github.com/alexxuyang/human-signals.blood/actions/workflows/benchmark.yml)

[English](README.md) · [MIT](LICENSE) · [数据许可](NOTICE)

在 Blood 测试、命令行工具和 CI 报告里用中英文解释进程信号。包名为 `human_signals`，仅查询静态数据，无运行时依赖，无需系统能力，不发送或拦截信号。已使用 Blood 0.0.28 验证。

跨平台 CI 和每周性能测试使用 Blood 0.0.28。手动运行 Benchmark 时，勾选 `compare_025` 可在同一台 Linux x64 机器上对照 0.0.25。

## 本地使用

在工作区根目录获取v0.1.0 源码。

```sh
git clone --branch v0.1.0 --depth 1 https://github.com/alexxuyang/human-signals.blood.git
```

将 `app` 与 `human-signals.blood` 并排放置。在父目录的 `workspace.blood` 中写入 `Workspace { members: ["app", "human-signals.blood"] }`，在应用的依赖中加入 `Dep { name: "human_signals" }`。把以下示例放在应用源码目录，执行 `blood test`。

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

## 接口

- `by_name("term")` 支持首尾空白、大小写和可选的 SIG 前缀。`by_number(15)` 返回含规范名称的完整 `Signal` 记录。未知输入返回 `.None`。
- `by_name_for(.Linux, "USR1")` 和 `by_number_for(.MacOs, 10)` 允许在本机解释另一平台的日志。默认按编译目标选择，支持 Linux x86-64、arm64 的 glibc 编号、macOS 和 Windows。其他目标默认返回 `.None`。
- `from_signal(s)` 接收官方监听器的 `std.sys.Signal`。`from_exit(output.status)` 只解析明确的信号终止状态。对 Shell 退出码可用 `shell_hint(code)` 或 `shell_hint_for(os, code)` 按 128 + N 推测。程序也可以直接返回 137，单凭 SIGKILL 无法判断是否内存不足。
- 保留 [human-signals 8.0.1](https://www.npmjs.com/package/human-signals/v/8.0.1) 的 `name`、`number`、`description`、`action`、`standard`、`forced`、`supported`，另加中文描述 `zh`。`supported` 只表示对应 Node 信号常量是否存在。三套目录都保留 npm 的回退条目，包括 SIGRT1–SIGRT31（34–64）。macOS 实际进程状态和 Shell 提示会排除这些实时信号编号。
- 只取一个字段时，可用 `number_of("term")` 得到 `.Some(15)`，或用 `name_of(15)` 得到 `.Some("SIGTERM")`。两者沿用编译目标平台的目录规则，包括别名和回退项。未知输入返回 `.None`。详见[性能对比](#性能对比)。

## Windows

- `by_number_for(.Windows, 21)` 返回 SIGBREAK，22 返回 SIGABRT。Node 还提供 SIGKILL 等兼容常量，常量存在不代表 Windows 能实际投递该信号。
- `from_windows_crt(n)` 解释 [Microsoft C 运行库信号](https://learn.microsoft.com/zh-cn/cpp/c-runtime-library/signal-constants)。旧编号 6 在这里映射到 SIGABRT（22），在 npm 目录中仍是未支持的 SIGIOT 回退项。Windows 上的 `from_exit` 只解释显式信号状态中的 CRT 编号，普通退出码不作推断，Shell 提示返回 `.None`。
- `from_windows_control(event)` 沿用 [Blood 控制台映射](https://github.com/anomalyco/blood/blob/v0.0.28/std/sys/pal/win/signals.blood)。Ctrl+C（0）对应 SIGINT，Ctrl+Break（1）对应 SIGBREAK，关闭（2）和关机（6）对应 SIGTERM，注销（5）对应 SIGHUP。Windows 下 `from_signal(.Quit)` 表示 Ctrl+Break。未知事件返回 `.None`。

## 性能对比

在 Apple M1 Max（macOS ARM64）上，`number_of` 和 `name_of` 分别耗时 **3.70 ns** 和 **1.33 ns**。如果需要描述或默认动作，用 `by_number` 获取完整记录，耗时 **5.00 ns**，高于 npm 和 Rust 只读取名称的耗时。

两轮共 66 批的中位数，单位为 ns/次，越低越好。

| 场景 | Blood 0.0.25 | [npm human-signals 8.0.1](https://www.npmjs.com/package/human-signals/v/8.0.1) | [Rust nix 0.31.4](https://docs.rs/nix/0.31.4/nix/sys/signal/enum.Signal.html) |
|---|---:|---:|---:|
| 标准名称 → 完整记录 (`by_name`) | 7.83 | 14.82 | 8.61 |
| 编号 → 完整记录 (`by_number`) | 5.00 | 2.51 | 2.04 |
| 名称规范化后查询 (`by_name`) | 17.05 | 85.90 | 65.52 |
| 未知名称 (`by_name`) | 5.14 | 18.04 | 16.07 |
| 越界编号 (`by_number`) | 0.47 | 3.45 | 2.03 |
| 按编号读英文描述 (`by_number`) | 5.02 | 7.57 | — |
| 名称 → 编号 (`number_of`) | 3.70 | 14.82 | 8.61 |
| 编号 → 名称 (`name_of`) | 1.33 | 2.51 | 2.04 |

Blood 和 Rust 1.82.0 使用 Release 构建，npm 使用 Node.js 24.19.0。固定输入循环测试不含进程启动和模块加载。名称规范化包含去空格、转大写和补 `SIG` 前缀，JS 和 Rust 的适配代码计入耗时。最后两行沿用前两行的 npm 和 Rust 对照数据。nix 没有对应的英文描述字段。

[复测步骤](benchmarks/README.md) · [原始数据 1](benchmarks/optimized1.json) · [原始数据 2](benchmarks/optimized2.json) · [每周 Linux x64 测试](https://github.com/alexxuyang/human-signals.blood/actions/workflows/benchmark.yml)

## 验证

[复测命令](README.md#verification)涵盖单元测试、子进程测试和可选的 npm 对照。Linux x64、Linux ARM64、macOS ARM64 和 Windows x64 各自使用本机 Node 常量和另外两套平台模拟数据，对比 393 条记录的七个字段。四个平台都验证真实子进程的正常退出，Unix 另测信号终止，Windows 另用 Python 信号常量核对 CRT 编号。Node 仅用于开发。信号数据沿用 Apache-2.0，原创代码采用 MIT 许可。
