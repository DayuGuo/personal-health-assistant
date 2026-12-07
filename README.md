# Personal Health Assistant / 个人健康助手

[中文](#中文) | [English](#english)

## 中文

把自己的 Google Health 记录接入 **ChatGPT dot（工作模式）**。每个人部署自己的 Cloudflare Worker，在自己的 dot 中安装 Personal Health 自定义 MCP 插件。活动、睡眠和健康指标按需只读查询；原始凭据不会交给模型。

### 新手：让 skill 带着安装

可以把 [Personal Health 安装助手](.agents/skills/personal-health-setup/SKILL.md) 安装到 Codex，然后说：

```text
使用 $personal-health-setup 帮我配置健康助手，每次只引导我做一步；先识别已有部署，保留现有授权和每日同步。
```

它会操作现有向导，遇到登录和本人同意时交给你，分别核验部署、授权和插件读取。[两步安装 skill／新手说明](docs/INSTALL-WITH-SKILL.md)。

### 从这里开始

准备 Node.js 24+、pnpm、Cloudflare 账户，以及有权访问 Google Health API 和相应记录的 Google 账户。使用 macOS 或 Linux；Windows 请使用 WSL。准备一个未使用、由你控制的子域名，或完整的 Worker `workers.dev` 地址。

```sh
git clone https://github.com/DayuGuo/personal-health-assistant.git
cd personal-health-assistant
pnpm install --frozen-lockfile
pnpm run setup
```

**请使用 `pnpm run setup`。`pnpm setup` 是 pnpm 自身的保留命令，不会运行本项目向导。**

选择中文或英文后，向导会：

1. 收集私有 Google 登录邮箱、公开维护者名称、Worker 名称和 HTTPS 地址，可另填独立的公开联系邮箱。留空时页面不显示联系邮箱。
2. 引导 Cloudflare 登录、选择账户，自动创建两块 KV，生成本地配置及个性化双语政策页。
3. 核对部署目标后部署，检查 HTTPS、MCP 的授权保护与 OAuth/CIMD 元数据。
4. 在公开页面就绪后，引导你配置 Google Cloud、Production 与两个 Web OAuth 客户端。你只需选择下载的客户端 JSON 文件，无需手写密钥文件或复制包含凭据的命令。
5. 打开本机 Google 同意页，验证实际令牌刷新和五个 Health 读取接口，并将凭据安全写入自己的 Cloudflare。
6. 生成 `.setup/CONNECT.md`，列出 dot 插件地址和授权参数。最后由本人在 ChatGPT 创建、安装、连接插件并实际调用一次。

Google 控制台配置、发布状态核对和本人同意不能由终端替代。Production 不等于 Google 审核通过，也不保证授权永久有效。ChatGPT 功能能否使用取决于账户和工作区权限。

### 日常使用：三个入口

- `get_health_overview`：最近 7 个完整日与此前 28 日比较，显示有效天数和证据，不补零。
- `get_onboarding_guide`：一次一个问题，了解关注方向、回顾时间和偏好；不保存目标或创建提醒。
- `get_data_status`：不展示健康数值，区分日期、缓存、缺失、授权、权限和接口故障。

公开站点的 `/start/` 提供双语入门表单。详见 [P1 工具和计算规则](docs/OVERVIEW.md)。

### 其他代理客户端

0.4.2 提供默认关闭的额外客户端白名单，支持精确 CIMD 和受限动态注册。Grok 网页预设来自官方元数据；Grok Bot、Meta Muse 仍需核对各自客户端参数并完成账号内实测。保留现有 ChatGPT 授权与每日同步。[兼容性、配置和验证边界](docs/AGENT-COMPATIBILITY.md)。

### 每日归档是可选项

- **不安装（默认）**：只使用 dot 按需查询，无需 Apps Script 或 Drive 权限。
- **保留现有**：向导不会访问或更改已有脚本、令牌、云盘文件或触发器。
- **新装独立归档**：导出源文件和双语指南到 `.setup/daily-sync/`，由本人在 Apps Script 完成独立授权和安装。此选项不会自动创建触发器，也不复用健康桥的令牌。

新版归档脚本只在能确认文件夹和归档文件由本人独占的情况下同步。共享或权限无法核对时会暂停。

### 继续、排错和使用

```sh
pnpm run setup --lang en       # 英文 / English
pnpm run setup --dry-run       # 仅查看计划，不写文件或调用云服务
pnpm run setup                # 从保存的进度继续
pnpm run setup --check         # 仅检查公开站点及 OAuth 发现，不检查私人健康数据
pnpm run setup --reauthorize   # 为本向导管理的部署重新授权
```

现有但非本向导生成的 `wrangler.toml`、已被占用的 Worker 名称或已解析的自定义主机名会被保护。请用干净的克隆目录新装，不要把已有配置和新装流程混用。下载的 Google JSON 含密钥，请本人妥善保管；向导只读取，不复制到仓库。

在 dot 选用 **@Personal Health**，问：“我昨晚睡得怎么样？先检查日期与新鲜度，再与我的历史记录比较。”更多入口见 [dot 使用模板](docs/DOT-PROMPTS.md)。

### 文档与开发

- [完整配置、恢复与安全边界](SETUP.md)
- [部署结构与验证](DEPLOY.md)
- [WHOOP / Google Health Coach 调研及产品方向](docs/PRODUCT.md)
- `src/`：MCP 与 Google Health 适配；`scripts/`：向导与诊断；`public/`：可配置网站模板；`apps-script/`：独立可选归档。

```sh
pnpm typecheck
pnpm test
pnpm exec wrangler deploy --dry-run
```

最后一条需要已生成的本地配置和站点。CLI 不会自动将插件发布到 ChatGPT 插件目录，也不自动创建 AI 监测计划。数据可能缺失或延迟；缺失不等于零，统计不是医疗诊断。当前日历默认 Europe/London，单次日期范围最多 90 天。

### 来源与许可证

改编自 [Ring8688/google-health-worker-mcp-V1](https://github.com/Ring8688/google-health-worker-mcp-V1)，上游基于 [tachibanayu24/fitbit-googlehealth-mcp](https://github.com/tachibanayu24/fitbit-googlehealth-mcp)。保留上游 MIT 版权与 [LICENSE](LICENSE)。

## English

Connect your Google Health records to **ChatGPT dot (Work mode)**. Each owner deploys their own Cloudflare Worker and installs a Personal Health custom MCP plugin in their own dot. Activity, sleep and health measurements are read on demand; Google credentials are never provided to the model.

### Beginner route: let a skill guide setup

Install [Personal Health Setup](.agents/skills/personal-health-setup/SKILL.md) in Codex, then ask:

```text
Use $personal-health-setup to set up my health assistant one step at a time. Check for an existing deployment first and preserve grants and daily sync.
```

It operates the existing wizard, hands personal login/consent to you, and verifies deployment, authorization and actual connector reads separately. [Skill installation and beginner guide](docs/INSTALL-WITH-SKILL.md).

### Start here

Requirements: Node.js 24+, pnpm, a Cloudflare account, and a Google account with access to the Health API and applicable records. Use macOS or Linux, or WSL on Windows. Prepare an unused subdomain you control or the full `workers.dev` URL for your Worker.

```sh
git clone https://github.com/DayuGuo/personal-health-assistant.git
cd personal-health-assistant
pnpm install --frozen-lockfile
pnpm run setup
```

**Use `pnpm run setup`. `pnpm setup` is pnpm's own reserved command and does not start this wizard.**

Choose Chinese or English. The wizard:

1. Collects the private Google login email, public maintainer name, Worker name and HTTPS origin. A separate public contact email is optional. Leaving it blank hides the contact link.
2. Guides Cloudflare login/account selection, creates two KV namespaces and generates local configuration and personalized bilingual policy pages.
3. Deploys after target review; verifies HTTPS, protected MCP and OAuth/CIMD discovery.
4. Once public pages are live, guides Google Cloud/Production and two Web OAuth clients. Select downloaded client JSON files instead of writing secret files or copying credential-bearing commands.
5. Opens local Google consent, proves an actual token refresh and five Health reads, and stores credentials securely in your Cloudflare account.
6. Writes `.setup/CONNECT.md` with dot connection settings. Personally create, install and connect the ChatGPT plugin, then make one actual tool call.

The terminal cannot replace Google console configuration, publishing-status checks or personal consent. Production is not Google verification or a promise of permanent authorization. ChatGPT account/workspace permissions still apply.

### Three everyday entry points

- `get_health_overview`: seven complete recent days vs the preceding 28, with valid-day coverage/evidence and no gap filling.
- `get_onboarding_guide`: one question at a time about focus, review time and preference; no saved goals or schedules.
- `get_data_status`: dates, cache, missing data, consent, permission and API failures without measurements.

The public `/start/` page offers a bilingual starter form. See [P1 tools and calculation rules](docs/OVERVIEW.md).

### Additional agent clients

Version 0.4.2 adds opt-in exact CIMD and restricted dynamic-registration rules. The Grok web preset uses official metadata; Grok Bot and Meta Muse still need their own client settings and account-level tests. Existing ChatGPT grants and daily sync are preserved. See [configuration and verification boundaries](docs/AGENT-COMPATIBILITY.md).

### Daily archiving is optional

- **Disabled (default):** on-demand dot queries only; no Apps Script or Drive permissions.
- **Keep existing:** no existing script, token, Drive file or trigger is accessed or changed.
- **New independent archive:** export sources and a bilingual guide to `.setup/daily-sync/`, then complete separate Apps Script consent and installation yourself. This option does not automatically create triggers or reuse the bridge token.

The updated archive script only syncs when it can verify that the folder and archive files are private to the owner. It pauses if they are shared or if permissions cannot be verified.

### Resume, inspect and use

```sh
pnpm run setup --lang en
pnpm run setup --dry-run       # Plan only; no file writes or cloud calls
pnpm run setup                # Resume saved progress
pnpm run setup --check         # Public HTTPS/OAuth only, not private Health reads
pnpm run setup --reauthorize   # Renew this installer's managed deployment
```

An unrecognized existing `wrangler.toml`, occupied Worker name or resolving custom hostname is protected. Use a clean clone for a new install. Do not mix legacy configuration with a new installation. Downloaded Google JSON files contain secrets: keep them private; the wizard reads them without copying them into the repository.

In dot choose **@Personal Health** and ask: “Review last night's sleep. Check dates and freshness, then compare with my history.” More [dot prompt recipes](docs/DOT-PROMPTS.md) are included.

### Documentation and development

- [Configuration, recovery and security boundaries](SETUP.md)
- [Deployment structure and verification](DEPLOY.md)
- [WHOOP / Google Health Coach research and product direction](docs/PRODUCT.md)
- `src/`: MCP and Health adapter; `scripts/`: wizard/diagnostics; `public/`: configurable site templates; `apps-script/`: separate optional archive.

```sh
pnpm typecheck
pnpm test
pnpm exec wrangler deploy --dry-run
```

The final command requires generated local configuration/site assets. The CLI does not publish a plugin to the ChatGPT directory or create AI monitoring schedules. Records may be missing or delayed; missing is not zero and statistics are not diagnoses. The current calendar default is Europe/London and a query can span at most 90 days.

### Attribution and license

Adapted from [Ring8688/google-health-worker-mcp-V1](https://github.com/Ring8688/google-health-worker-mcp-V1), originally based on [tachibanayu24/fitbit-googlehealth-mcp](https://github.com/tachibanayu24/fitbit-googlehealth-mcp). Upstream MIT copyright is preserved in [LICENSE](LICENSE).
