# WhyBook V1.1 托管 AI 服务配置

使用者如需自管 AI 额度，请阅读[个人网关指南](PersonalAI.md)。个人网关单独部署，支持访客和账号模式。它只接收短期网关令牌，不接收浏览器直接提交的服务商密钥。本文仅介绍托管模式。

未配置外部服务的访客模式只在本机保存和处理图片。示例题带有预先编写的解析。上传新题时如果没有可用的 AI 服务，可以直接手动整理，不会产生外部 AI 费用。

托管模式采用独立 Node.js 后端。客户端先用 Supabase 登录，后端逐次核验登录令牌，再调用支持图片及严格 JSON Schema 的模型。请先阅读 [Supabase 配置](Supabase.md) 并完成数据库迁移。

## 1. 准备模型和密钥

1. 登录 [OpenAI API 平台](https://platform.openai.com/api-keys)，在准备使用的项目里创建密钥，设置可用预算与费用提醒。模型 API 可能单独收费。
2. 确认项目有权限使用支持图片输入和结构化输出的模型。示例使用 [`gpt-5.4-mini`](https://developers.openai.com/api/docs/models/gpt-5.4-mini)，以你的供应商和项目实际权限为准。
3. 把密钥保存在密钥管理器。不要发送到聊天、前端、截图、代码仓库或手机安装包。

## 2. 在电脑上启动后端

在项目根目录打开终端。建议使用 Node.js 24 LTS。如已安装依赖可跳过第一行。已有配置文件时保留原文件。

```sh
npm ci
cp server/.env.example server/.env
```

Windows PowerShell 的复制命令为 `Copy-Item server/.env.example server/.env`。打开 `server/.env` 并填写下表。

| 变量 | 应填写的内容 |
| --- | --- |
| `SUPABASE_URL` | 与前端一致的 Supabase 项目网址 |
| `SUPABASE_ANON_KEY` | 同一个项目的 publishable 或 anon 公钥，不要使用 service role 密钥 |
| `AI_API_KEY` | 模型供应商的私密密钥 |
| `AI_BASE_URL` | 默认 `https://api.openai.com/v1`，不要在末尾加 `/chat/completions` |
| `AI_MODEL` | 具有图片理解和严格结构化输出能力的模型 ID |
| `AI_ALLOWED_ORIGINS` | 允许的前端源，用英文逗号分隔。例如 `http://localhost:5173,http://localhost:3000,capacitor://localhost,https://localhost`。只写协议、主机和可选端口，末尾不加斜杠 |
| `PORT` | 后端端口，默认 `8787` |
| `TRUSTED_PROXY_IPS` | 本地留空。部署到受控反向代理后，可填写会覆写转发请求头的代理 IP，用英文逗号分隔 |

运行以下命令并保持终端开启。

```sh
npm run api
```

在同一电脑的浏览器打开 `http://localhost:8787/health`。看到 `{"ok":true}` 代表服务进程可访问。该探测不会验证密钥余额、登录或模型权限。

## 3. 启动客户端

在根目录用 `.env.example` 创建 `.env.local`，保留已填好的 Supabase 登录配置。客户端只需要如下公开字段，其中示例值需替换。

```dotenv
VITE_MODE=live
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-key
VITE_AI_API_URL=http://localhost:8787
```

`VITE_AI_API_URL` 是后端地址，末尾不带 `/api`。前缀为 `VITE_` 的变量对用户公开。严禁把模型密钥放进任何这类变量。

在第二个终端运行 `npm run dev`，打开输出的本地地址，注册或登录。修改前端环境变量后要重启开发服务，若使用已打包版本则须重新构建。修改后端变量后重启 `npm run api`。

**手机调试**　手机中的 localhost 指手机本身。部署后端到可访问的 HTTPS 域名，把客户端的 `VITE_AI_API_URL` 改为该地址。浏览器版应允许真实网页的源。Capacitor 原生包默认允许 iOS 的 `capacitor://localhost` 和 Android 的 `https://localhost`。自定义原生源时要同步更新白名单。网页和后端均应通过 HTTPS 提供，本机回环地址可用于开发。

## 4. 用没有个人信息的原创题验证

先确认已选 AP Chemistry，开启考试示范和关键概念。将下题打印或截成图片，避免包含姓名、校名、账号、考号或通知。

> In a sealed vessel at constant temperature, the reaction N₂O₄(g) ⇌ 2 NO₂(g) is at equilibrium. The volume is suddenly halved. Explain how Qc compares with Kc immediately after compression and predict the direction of the net reaction.

1. 从相册导入，裁剪并确认。检查英文题干、下标和可逆符号，核对候选课程与化学平衡知识点。识别有误时先手动改正。
2. 用英文填写两行作答过程，第一行写 `Both concentrations double.`，第二行写 `Qc stays constant because the factors cancel.`。选择 **Analyze My Mistake**，核对是否识别出第二步忽略了分子浓度的平方。压缩瞬间两种浓度都加倍，反应商也加倍，大于平衡常数，净反应向左。检查英文解释、关键概念和考试作答示范。
3. 删除作答后选择 **Get Solution**，确认它给出一般解析。再试着把数字改成 `[?]`，应先提示核对题面。
4. 选择引导模式再生成，确认完整答案可延后揭晓。保存并重开题目，检查历史课程和原题语言。
5. 另试小学五年级的算术题和高中物理受力题。重点核对年级方法、方向与单位。遇到图文不完整应要求补充。模型可能出错，人工复核后再采用。

## 5. 生产部署与隐私

- 将 Node 服务和前端分开部署。后端需要 `server/`、`src/curricula/`、`src/services/image.ts`、`src/aiSchemas.ts`、`src/types.ts`、根目录包清单及锁文件。以项目根目录为工作目录执行 `npm ci --include=dev` 和 `npm run api`。启动工具 `tsx` 当前属于开发依赖。只向静态主机发布前端的 `dist/`。
- 后端环境变量建议由部署平台注入。生产白名单保留实际使用的源。反向代理应允许 36 MiB 的 JSON 请求体和超过 80 秒的上游等待，禁用请求体和授权头日志。裸 HTTP 服务只放在受保护的网络内，通过 HTTPS 代理访问。
- 识别会向模型发送本题所有已选图片、图片用途和候选课程信息。诊断和解题还会发送学生确认的题面、图表、当前作答、作答过程、手动输入或识别的参考答案、课程背景和学习偏好。发送图片前必须逐张预览、确认，只能发送处理图。缺少处理图时须重新处理，不会自动发送原图。个人笔记、旧作答快照、重做历史、账号 ID 和登录令牌不会传给模型。图片及自由文本中仍可能有人名等敏感信息，拍摄前务必遮挡姓名、学校、学号和考试编号。账号云同步会另行保存原图，裁剪前也要做好脱敏。
- 请求带 `store: false`，该设置不能保证零数据保留。供应商的审计、滥用监控、数据保留和跨境处理取决于合同、配置与所在地区。上线前确认授权、未成年人保护、删除机制与地区合规。
- 使用 OpenAI 服务前，请遵守[服务协议](https://openai.com/policies/services-agreement/)及[未成年人使用指南](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance)。未成年人使用前应取得监护人同意。对未满 13 岁或低于当地数字同意年龄的儿童，在落实获批的零数据保留及所需保护措施前，不要处理其个人信息。[Gemini API 条款](https://ai.google.dev/gemini-api/terms)限制为成年人的专业或业务用途，禁止在面向未成年人或可能被其访问的产品中接入该服务。
- 后端只尝试将账号 ID、操作、结果状态写入 `ai_requests`，时间和主键由数据库提供。失败日志不含题目或令牌。此表允许用户写入自己的记录，不能充当账单或安全审计凭据。
- 后端单进程每分钟按 IP 限制 60 次，按已登录用户限制 12 次，三种接口合计。服务重启后重置。多实例上线需共享限流计数器，并在网关设置并发与费用上限。同一账号同类请求并发时返回 409。模型请求超时为 60 秒，客户端总等待上限为 80 秒。仅在模型上游明确返回 502 或 503 时自动重试一次，沿用原截止时间。取消或超时不能保证供应商停止计费。

## 6. 常见故障

| 现象 | 处理方法 |
| --- | --- |
| 看不到托管 AI 入口 | 检查是否使用 live 模式、配置了后端 URL 并登录。访客不能使用托管 API，但可配置个人网关 |
| 401 | 重新登录，检查前后端的 Supabase 项目和公钥是否一致 |
| 403 或浏览器跨域提示 | 检查前端地址栏的源是否精确列在白名单，检查代理是否支持 OPTIONS |
| 400、413 或 422 | 重拍清晰单题，每题最多 5 张 JPEG、PNG 或 WebP 图片，每张不超过 8 MiB，编码后的请求体合计不超过 36 MiB。作答过程最多 60 个非空行。请求被拒绝时可手动填写 |
| 429 | 稍后重试，检查供应商额度和后端请求限制 |
| 502、503 或 504 | 检查供应商模型权限、接口类型、网络和代理超时。确认支持 `image_url`、`json_schema`、`store` 与 `max_completion_tokens`。编辑内容保留后可手动继续 |

## 7. 开发与测试入口

- `src/services/ai.ts` 负责客户端调用、最小字段选择、取消及英文错误提示。
- `server/app.ts` 提供 `POST /api/recognize`、`POST /api/diagnose`、`POST /api/solve` 和 `GET /health`。三个 POST 接口要求 `Authorization: Bearer <Supabase 用户访问令牌>`。
- `server/prompts.ts` 独立定义题面识别、学生作答识别、课程分类、错因诊断、解答与学科复核提示。前三项共用一次视觉请求，节省重复上传开销。诊断与解答按学段、学科、题型和偏好组合。复核依靠同一模型的验算指令，仍需人工检查。年级、课程版本、题目等动态内容作为数据单独传入。
- `server/schemas.ts` 用 Zod 生成严格 JSON 结构。前后端共同使用 `src/aiSchemas.ts` 校验模型返回值。课程目录未核验时只使用通用标签。
- `server/analysis.ts` 校验版本、步骤原文和顺序、首个错误与答案状态。无作答时只请求一般解答。只有最终答案时只能核对结果或给出假设。存在未核对的识别标记时，诊断接口直接请求澄清，避免把模糊内容送入个性化分析。识别不会提供可靠的手写坐标，当前通过图片对照核实步骤。
- `server/providers.ts` 封装模型和 Supabase 的 HTTP 调用。兼容 Chat Completions 的服务可通过环境变量切换。协议不同的供应商可替换 `Services.generate`。
- 在项目根目录运行 `node --import tsx --test tests/ai.test.ts`。测试启动临时回环 HTTP 服务，模拟 Supabase 和模型响应，不消耗外部额度。已检查鉴权、隐私字段、图片校验、课程提示、六种诊断状态对应的结构、步骤一致性、超时、重复请求、临时错误重试和限流。真实服务的权限、识别精度、解题质量、费用和移动端网络仍需接入凭证后验证。
