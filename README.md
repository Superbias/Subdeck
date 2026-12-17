# Subdeck

在浏览器里用表单或 YAML 编辑 Mihomo 订阅，支持 Native SMP3 多链路配置。单个 HTML 文件可离线运行，无需启动服务。

**[下载 Subdeck.html](https://github.com/Superbias/Subdeck/releases/download/v0.1.0-alpha.1/Subdeck.html)** · [预发布说明和 SHA-256 校验值](https://github.com/Superbias/Subdeck/releases/tag/v0.1.0-alpha.1) · [移动端预览](docs/screenshots/mobile.png)

> **当前为本地原型。** 登录、发布、历史版本和回收站只在浏览器中模拟。订阅链接是示例地址。数据保存在浏览器本地，可能以明文留存。请使用虚构数据，勿输入真实密码、密钥或订阅内容。

![Subdeck 节点列表](docs/screenshots/preview.png)

## 试用

下载并双击打开 `Subdeck.html`。首次打开已进入演示账号。左下角可退出，重新登录使用 `admin` 和 `subdeck`。右上角「本地演示」可重置示例数据。

1. 打开「新增节点」，搜索 [协议](docs/screenshots/protocols.png)。可以新建、复制节点，或导入一条分享链接与单节点 YAML。
2. 切换到 [传输与安全](docs/screenshots/edit.png)，配置 Reality、WebSocket 或 gRPC。在「节点 YAML」核对字段，或打开[完整 YAML 编辑器](docs/screenshots/yaml.png)。
3. 编辑策略组、监听器和分流规则。在示例规则中搜索 `site-9850`，试试调整匹配顺序或目标策略。
4. 点击「保存并发布」模拟发布。可以从历史版本恢复到草稿，或从「…」下载当前 YAML。

## 协议与校验

- 27 个配置入口，包括 [Mihomo 出站代理](https://wiki.metacubex.one/config/proxies/)、SMP3 和 DIRECT、DNS、Rematch 三种特殊出站。表单覆盖常用字段，复杂或未识别的字段可在单节点 YAML 中编辑。
- 单条分享链接可解析 VLESS、VMess、Trojan、SS、Hysteria2、TUIC、AnyTLS、SOCKS5、HTTP(S) 的常见格式。导入后请核对预览，扩展参数可能因客户端而异。
- 检查 YAML 语法、部分必填字段、端口、名称冲突、引用和循环代理链。原型没有运行代理内核，也不测试节点连通性。

### Native SMP3

表单参照 [SMP3 Multipath Kit v2.7.1 的 Mihomo 适配器](https://github.com/Superbias/smp3-multipath-kit-public/blob/b52a8f55629c35682dbb2c7a868a99b75c736a2f/adapters/mihomo/outbound/smp3.go)。实际使用需要带 SMP3 适配器的客户端，Standalone 使用另一套配置格式。

- [组合链路](docs/screenshots/smp3.png) 只引用当前文件中定义的子代理。编号从 0 开始，`leg1-fallback` 是第二条链路的备用代理。
- 流式链路默认上限 16，可配置为 1–256。UDP 默认关闭，开启后最多两条链路。
- [链路调度](docs/screenshots/smp3-scheduling.png) 支持启动首选链路、宽限期、容量与激活模式。高级配置包含救援预算、重传超时和诊断选项。

## 从源码构建

使用 Node.js 22 或 24 和 npm。在项目根目录执行以下命令，生成 `Subdeck.html` 并运行单元测试。

```sh
npm ci
npm run build
npm test
```

浏览器回归测试另需 Python 和 Playwright。建议在虚拟环境中执行。

```sh
python -m pip install playwright
python -m playwright install chromium
python test_editor.py
```

应用使用 [yaml](https://github.com/eemeli/yaml)、[Lucide](https://lucide.dev/) 和 [flag-icons](https://github.com/lipis/flag-icons)，由 [esbuild](https://esbuild.github.io/) 打包。单文件制品内含随附的第三方许可声明。
