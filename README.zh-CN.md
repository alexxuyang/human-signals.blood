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
- `by_name_for(.Linux, "USR1")` 和 `by_number_for(.MacOs, 10)` 允许在本机解释另一平台的日志。默认按编译目标选择，支持 Linux x86-64、arm64 的 glibc 编号和 macOS。其他目标默认返回 `.None`。
- `from_signal(s)` 接收官方监听器的 `std.sys.Signal`。`from_exit(output.status)` 只解析明确的信号终止状态。对 Shell 退出码可用 `shell_hint(code)` 或 `shell_hint_for(os, code)` 按 128 + N 推测。程序也可以直接返回 137，单凭 SIGKILL 无法判断是否内存不足。
- 保留 [human-signals 8.0.1](https://www.npmjs.com/package/human-signals/v/8.0.1) 的 `name`、`number`、`description`、`action`、`standard`、`forced`、`supported`，另加中文描述 `zh`。`supported` 只表示对应 Node 信号常量是否存在。两套目录都保留 npm 的回退条目，包括 SIGRT1–SIGRT31（34–64）。macOS 实际进程状态和 Shell 提示会排除这些实时信号编号。

## 验证

[复测命令](README.md#verification)涵盖单元测试和可选的 npm 对照。CI 在 Linux x64、Linux ARM64 和 macOS ARM64 上分别使用本机 Node 常量，并以另一平台的模拟常量作交叉检查，每次对比 262 条记录的七个字段。Windows x64 验证显式平台查询及本机查询返回空值。四个平台都验证子进程正常退出，Unix 平台另测信号终止。Node 仅用于开发。信号数据沿用 Apache-2.0，原创代码采用 MIT 许可。
