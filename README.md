# Subdeck

自托管的 Mihomo 订阅管理台，支持可视化表单、YAML 源码和 Native SMP3 多链路配置。可以在浏览器里创建、编辑、发布、删除和恢复订阅，也可以单独下载离线演示版。

**[服务器安装包](https://github.com/Superbias/Subdeck/releases/download/v0.5.0/subdeck-0.5.0.tar.gz)** · [发布说明与校验值](https://github.com/Superbias/Subdeck/releases/tag/v0.5.0) · [离线演示版](https://github.com/Superbias/Subdeck/releases/download/v0.5.0/Subdeck.html) · [移动端预览](https://github.com/Superbias/Subdeck/blob/v0.5.0/docs/screenshots/mobile.png)

## 安装到新服务器

使用带 systemd 的 Debian 12、Debian 13 或 Ubuntu 24.04，允许服务器访问系统软件源。安装器不会修改 DNS、防火墙或云安全组。

| 访问方式 | 管理页面示例 | 准备工作 |
| --- | --- | --- |
| 域名 + HTTPS | `https://sub.example.com/subdeck/` | 将 A 记录指向服务器，核对 AAAA 记录。自动申请证书需开放 TCP 80、443 |
| IPv4 + HTTP | `http://192.168.1.10:8080/subdeck/` | 仅向可信内网或 VPN 开放选定端口，无需域名和证书 |

> **HTTP 不加密管理员密码、登录会话、下载地址和订阅内容。** 公网部署建议使用域名和 HTTPS。不同端口的服务可能收到同一主机的 Cookie，避免与不可信的应用共用 IP。

### 1. 获取安装包

在有 curl 的机器上执行，或从 Release 下载安装包和 SHA256SUMS 后上传。已编译的安装包无需 npm 或 Docker。

```sh
base=https://github.com/Superbias/Subdeck/releases/download/v0.5.0
curl -fLO "$base/subdeck-0.5.0.tar.gz"
curl -fLO "$base/SHA256SUMS"
grep '  subdeck-0.5.0.tar.gz$' SHA256SUMS | sha256sum -c -
tar -xzf subdeck-0.5.0.tar.gz
cd subdeck-0.5.0
```

也可以直接从源码安装。以下命令代替上面的下载和解压步骤，安装器会用锁文件自动构建，需要能访问 npm。

```sh
git clone --branch v0.5.0 --depth 1 https://github.com/Superbias/Subdeck.git
cd Subdeck
```

### 2. 交互式安装

```sh
sudo bash install.sh
```

- 有域名时输入域名，在自动申请证书和已有证书之间选择。自动申请会先询问邮箱和协议确认。
- 没有域名时直接按回车，确认 IPv4 和端口。默认端口为 8080。输入大写 `HTTP` 确认后才会安装。安装器只从本机路由推断地址，请核对后再使用。地址无法自动识别时手动输入。
- 选择本机地址时，Nginx 仅绑定该地址。若填写 NAT 映射的外部地址，Nginx 会监听所有 IPv4 接口，请限制来源并确保内外端口一致。客户端必须使用配置的地址访问。

#### 非交互式安装

自动化部署可跳过向导，直接选择下面一条命令。HTTP 模式必须指定 `--allow-http`，端口可选 80 或 1024–65535。首次安装发行版 Nginx 时默认站点需要短暂使用 80 端口，脚本会在全新 HTTP 安装中关闭这个默认站点。

```sh
sudo bash install.sh --ip 192.168.1.10 --port 8080 --allow-http
```

将示例域名和邮箱换成你自己的。阅读并同意 [Let's Encrypt 订户协议](https://letsencrypt.org/repository/) 后，使用 `--agree-tos` 申请证书。安装器通过 [HTTP-01 验证](https://letsencrypt.org/docs/challenge-types/#http-01-challenge)申请证书，启用 Certbot 定时续期和 [Nginx 重载钩子](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates)。

```sh
sudo bash install.sh --domain sub.example.com --email admin@example.com --agree-tos
```

如果已有证书，请改用下面的命令。提供完整 PEM 证书链和无口令的匹配私钥。脚本会复制到 `/etc/subdeck/{fullchain,privkey}.pem`。此方式需自行续期、更新副本并执行 `sudo nginx -t && sudo systemctl reload nginx`。

```sh
sudo bash install.sh --domain sub.example.com --cert /path/fullchain.pem --key /path/privkey.pem
```

脚本安装 Node.js、Nginx 和所需依赖，创建独立服务账号、数据目录和 systemd 服务，写入 `/etc/nginx/conf.d/subdeck.conf`，检查配置并按所选协议验证管理页。建议使用全新服务器。已有 Docker 反代、面板或网站的机器请先检查端口和域名规划。脚本会拒绝其他服务占用的所需端口、已检测到的同名站点和已有 Subdeck 目录，不会迁移原有静态链接。可使用 `bash install.sh --help` 查看参数。

### 3. 登录和发布

打开安装器最后显示的管理地址，使用账号 `admin`。以下命令在服务器本地查看随机初始密码。

```sh
sudo cat /etc/subdeck/initial-password
```

1. 登录后点击「账号设置」修改密码，再删除初始密码文件。密码修改或服务重启会使会话失效，单次登录最长 8 小时。
2. 点击「新建订阅」，输入文件名并确认。创建后即可复制随机链接。可视化编辑节点或粘贴完整 YAML，点击「保存并发布」更新同一链接。
3. 客户端使用管理页复制出的链接，例如 `https://sub.example.com/s/<随机令牌>` 或 `http://192.168.1.10:8080/s/<随机令牌>`。浏览器不支持自动复制时可手动复制。**持有链接即可下载完整订阅**，请保护链接，避免上游代理记录或缓存请求。新文件自动生效，无需逐个修改 Nginx。
4. 保留最近 3 个历史版本。移入回收站后原链接返回 404，恢复后同一链接重新生效。单个文件最大 4 MiB。

在可视化编辑器删除节点时，确认框会预览关联变更。确认后从策略组移除该节点，删除以它为出站目标的规则和子规则，清除监听器、链式代理、隧道、代理及规则提供者和常见 DNS 地址中的代理引用。SMP3 同步移除关联链路、对应带宽和失效的备用配置，并调整启动链路编号。

修改先进入草稿。移除引用可能让流量改用后续规则、默认出口或直连。请核对 YAML，尤其是自定义字段。没有动态成员来源的空组、没有链路的 SMP3 节点需要补充成员或删除后再发布。

在「策略组」中新建或编辑组时，可拖动左侧手柄，或用上下箭头调整组内成员顺序。下方搜索可添加节点或其他策略组，新增成员排在末尾。点击「应用修改」写入 YAML 草稿，确认顺序后「保存并发布」。这里只能排序显式列出的成员，动态提供者返回的节点由提供者管理。

侧栏的「批量编辑订阅」支持多选订阅，粘贴多条节点分享链接或节点 YAML，并为每份订阅选择要加入的策略组。也可以批量调整已有节点的组成员关系。「策略组 → 批量编辑」只操作当前订阅，可多选节点和策略组，一次加入组尾或移除显式成员。移除成员会保留订阅里的节点定义。

先预览每份订阅的变更，再写入草稿。切换订阅时草稿会保留在当前页面。可以单独保存并发布，也可以用侧栏的「批量发布草稿」勾选多份草稿。线上逐份发布，并显示各文件的结果。

## 订阅安全

选中订阅，在文件名下点击盾牌按钮，或从「… → 订阅安全」进入。每个文件独立设置，点击「保存设置」后立即对后续下载生效，无需发布 YAML。只有管理员可以调整规则和查看记录。默认允许下载，永久有效，不限 IP。

| 设置 | 行为 |
| --- | --- |
| 允许订阅下载 | 关闭后暂停，重新打开可沿用原链接。暂停不删除文件。 |
| 到期时间 | 按浏览器本地时区输入，服务器按绝对时间判断。清空可取消到期限制。 |
| IP 白名单 | 每行一个 IPv4、IPv6 或 CIDR 网段，最多 100 条。填写后仅允许命中任一规则的来源。空列表不限制 IP。 |
| 记录下载请求 | 默认保存最近 100 条匹配当前订阅的 GET/HEAD 请求，记录时间、脱敏 IP、方法和处理结果。关闭并保存会清空该文件的记录。 |
| 重置订阅链接 | 单独确认后立即换成新的随机地址，旧链接失效。请重新复制链接到所有客户端。 |

暂停、过期、IP 不符或启用白名单后无法识别来源均返回 404。链接失效无法撤回已经下载的文件。如果文件中的节点凭据已泄露，还需要更换节点凭据。只使用 HTTPS 或可信网络，关闭 CDN 对下载路径的缓存。

**反向代理注意事项**　标准安装由 Nginx 覆盖 `X-Subdeck-IP`，采用 `$remote_addr` 作为来源。部署在 CDN 或其他代理后时，请先配置可信代理来源和真实 IP 解析，再启用白名单。切勿直接信任客户端提交的转发头，也不要将共享代理地址加入白名单。脱敏仅覆盖应用内的访问记录，不会清除代理或 CDN 的历史日志。

**旧链接迁移**　仅适用于已接入 Subdeck 的原有链接。迁移前需将旧地址的 Nginx 精确匹配规则改为和 `/s/` 一样的反向代理，保留原路径，同时取消静态文件直出。确认链接索引及 `legacy.json` 映射正确后，在「订阅安全」中选择「迁移到随机链接」。普通安装不自动接管已有网站的静态路径。

## 维护和升级

- 订阅位于 `/var/lib/subdeck/subscriptions/`。管理员密码哈希、链接索引、回收站和历史快照存放在 `/var/lib/subdeck/`。不要把这些目录放入 Web 根目录或提交到 Git。
- 备份时暂停写入，妥善加密保存整个 `/var/lib/subdeck/`、`/etc/subdeck/`、站点配置和相应证书。只备份 YAML 无法保留订阅链接。
- 用此安装器安装的服务可以在新版解压目录执行 `sudo bash install.sh --upgrade`。升级前保存草稿和备份。脚本备份旧程序及服务单元，保留密码、数据、原有访问协议、地址、端口和 Nginx 设置，升级检查失败时尝试回退程序。请勿对其他部署方式运行升级命令。
- 排查访问问题时检查 DNS 和端口，再执行下列命令。最后一条只适用于自动证书模式。

```sh
sudo systemctl status subdeck nginx
sudo journalctl -u subdeck -n 50 --no-pager
sudo nginx -t
sudo systemctl status certbot.timer
```

![Subdeck 节点列表](docs/screenshots/preview.png)

## 离线试用

> 离线版在浏览器中模拟登录、发布和回收站，链接为示例，浏览器可能以明文保留数据。只使用虚构数据，勿输入真实凭据。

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
npm run build:server
npm test
# Linux 下使用临时目录和 Unix 套接字验证订阅安全
python3 deploy/test-access.py
```

服务端产物位于 `.local/server/`。运行 `python3 deploy/package.py` 可在 `.local/release/` 中生成安装包、离线版和 SHA256SUMS。集成测试 `deploy/test-install.py` 仅用于隔离的测试机，可使用 `--ip 127.0.0.1 --allow-http`，或将 `subdeck.test` 解析到本机并使用该域名的自签证书执行首次安装。空目录首次运行测试后，执行升级，再用 `python3 deploy/test-install.py --after-upgrade` 检查持久化。

浏览器回归测试另需 Python 和 Playwright。建议在虚拟环境中执行。

```sh
python -m pip install playwright
python -m playwright install chromium
python test_editor.py
```

应用使用 [yaml](https://github.com/eemeli/yaml)、[Lucide](https://lucide.dev/) 和 [flag-icons](https://github.com/lipis/flag-icons)，由 [esbuild](https://esbuild.github.io/) 打包。单文件制品内含随附的第三方许可声明。
