# human-signals.blood 性能测试

在 Apple M1 Max、macOS arm64 上测试，优化前的基线提交为 `6996ea1`。Blood 0.0.25 和 Rust 1.82.0 均以 release 模式编译。Node.js 24.19.0 使用 human-signals 8.0.1，Rust 使用 [nix 0.31.4](https://docs.rs/nix/0.31.4/nix/sys/signal/enum.Signal.html)。

## 优化后

沿用基线环境和输入，表格为[第一轮](optimized1.json)和[第二轮](optimized2.json)合并后的中位数，单位 ns/次，越低越好。

| 场景 | Blood | npm | Rust nix |
|---|---:|---:|---:|
| name | 7.83 | 14.82 | 8.61 |
| number | 5.00 | 2.51 | 2.04 |
| normalized | 17.05 | 85.90 | 65.52 |
| unknown name | 5.14 | 18.04 | 16.07 |
| unknown number | 0.47 | 3.45 | 2.03 |
| description | 5.02 | 7.57 | — |
| number_of | 3.70 | 14.82 | 8.61 |
| name_of | 1.33 | 2.51 | 2.04 |

标准名称直接匹配，其他输入保留去空格和大小写转换。编号通过平台索引访问静态表。原接口仍返回完整记录，按编号查询时落后于只取名称的 npm 和 Rust。新增的 `number_of` 与 `name_of` 只返回编号或规范名称。最后两行复用前两行的 npm 和 Rust 对照样本，不计作独立胜场。

## 优化前

以下为原基线的两轮合并中位数，单位 ns/次。

| Case | Blood | npm | Rust nix |
|---|---:|---:|---:|
| name | 18.32 | 14.68 | 8.63 |
| number | 7.75 | 2.50 | 2.05 |
| normalized | 16.92 | 85.76 | 65.13 |
| unknown name | 12.81 | 17.85 | 15.98 |
| unknown number | 0.63 | 3.43 | 2.03 |
| description | 7.79 | 7.58 | — |

## 测试方法

每次运行启动三轮独立进程，每轮轮换三种实现的执行顺序。每个进程每项预热 6 批、采集 11 批，每批轮询 8 个固定输入共 262,144 次。每项每种实现合计 66 个批次，逐批核对累加结果。计时包含循环和结果消费，排除构建、加载和进程启动。源数据见 [第一次](run1.json) 和 [第二次](run2.json)。

- name 和 number 分别按标准名称取编号、按编号取名称长度。npm 直接读预建对象，Rust 使用 Signal 解析、try_from 和 as_str，Blood 返回信号结构体后读取字段。
- normalized 包含空格、混合大小写和省略 SIG 的输入。Blood 使用内建处理，JS 与 Rust 在计时内自行去空格、转大写、补前缀。这一项比较完整处理流程，结果会受适配代码影响。
- unknown name 和 unknown number 累加未命中次数。无效编号只覆盖 0 和大于 64 的值，范围检查可提前返回。
- description 按编号取英文描述长度。样本均为 ASCII。nix 无对应字段。
- 结果反映固定输入的热循环吞吐量，编译器优化、分支预测和缓存均会影响结果。未测量信号投递、进程启动或其他系统的延迟。

## 在 macOS 或 Linux 上复测

从仓库根目录运行，需预装 Blood、Node.js、npm 和 Cargo。Rust 依赖由 Cargo.lock 锁定。

```sh
tmp=$(mktemp -d)
npm install --prefix "$tmp" --ignore-scripts --no-audit --no-fund human-signals@8.0.1
for i in 1 2; do
  node tools/bench.mjs "$tmp/node_modules/human-signals" > "$tmp/run$i.json" || exit 1
done
node tools/report.mjs "$tmp/run1.json" "$tmp/run2.json"
```
