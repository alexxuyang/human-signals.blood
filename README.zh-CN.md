# human-signals.blood

[![CI](https://github.com/alexxuyang/human-signals.blood/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/alexxuyang/human-signals.blood/actions/workflows/ci.yml)

[English](README.md) · [MIT](LICENSE) · [数据许可](NOTICE)

在 Blood 测试、命令行工具和 CI 报告里用中英文解释进程信号。包名为 `human_signals`，仅查询静态数据，无运行时依赖，无需系统能力，不发送或拦截信号。已使用 Blood 0.0.25 验证。

## 本地使用

将 `app` 与 `human-signals.blood` 并排放置。在父目录的 `workspace.blood` 中写入 `Workspace { members: ["app", "human-signals.blood"] }`，在应用的依赖中加入 `Dep { name: "human_signals" }`。把以下示例放在应用源码目录，执行 `blood test`。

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

## 接口

- `by_name("term")` 支持首尾空白、大小写和可选的 SIG 前缀。`by_number(15)` 返回规范名称。未知输入返回 `.None`。
- `by_name_for(.Linux, "USR1")` 和 `by_number_for(.MacOs, 10)` 允许在本机解释另一平台的日志。默认按编译目标选择，支持 Linux x86-64、arm64 的 glibc 编号、macOS 和 Windows。其他目标默认返回 `.None`。
- `from_signal(s)` 接收官方监听器的 `std.sys.Signal`。`from_exit(output.status)` 只解析明确的信号终止状态。对 Shell 退出码可用 `shell_hint(code)` 或 `shell_hint_for(os, code)` 按 128 + N 推测。程序也可以直接返回 137，单凭 SIGKILL 无法判断是否内存不足。
- 保留 [human-signals 8.0.1](https://www.npmjs.com/package/human-signals/v/8.0.1) 的 `name`、`number`、`description`、`action`、`standard`、`forced`、`supported`，另加中文描述 `zh`。`supported` 只表示对应 Node 信号常量是否存在。三套目录都保留 npm 的回退条目，包括 SIGRT1–SIGRT31（34–64）。macOS 实际进程状态和 Shell 提示会排除这些实时信号编号。

## Windows

- `by_number_for(.Windows, 21)` 返回 SIGBREAK，22 返回 SIGABRT。Node 还提供 SIGKILL 等兼容常量，常量存在不代表 Windows 能实际投递该信号。
- `from_windows_crt(n)` 解释 [Microsoft C 运行库信号](https://learn.microsoft.com/zh-cn/cpp/c-runtime-library/signal-constants)。旧编号 6 在这里映射到 SIGABRT（22），在 npm 目录中仍是未支持的 SIGIOT 回退项。Windows 上的 `from_exit` 只解释显式信号状态中的 CRT 编号，普通退出码不作推断，Shell 提示返回 `.None`。
- `from_windows_control(event)` 沿用 [Blood 控制台映射](https://github.com/anomalyco/blood/blob/v0.0.25/std/sys/pal/win/signals.blood)。Ctrl+C（0）对应 SIGINT，Ctrl+Break（1）对应 SIGBREAK，关闭（2）和关机（6）对应 SIGTERM，注销（5）对应 SIGHUP。Windows 下 `from_signal(.Quit)` 表示 Ctrl+Break。未知事件返回 `.None`。

## 验证

[复测命令](README.md#verification)涵盖单元测试、子进程测试和可选的 npm 对照。Linux x64、Linux ARM64、macOS ARM64 和 Windows x64 各自使用本机 Node 常量和另外两套平台模拟数据，对比 393 条记录的七个字段。四个平台都验证真实子进程的正常退出，Unix 另测信号终止，Windows 另用 Python 信号常量核对 CRT 编号。Node 仅用于开发。信号数据沿用 Apache-2.0，原创代码采用 MIT 许可。
