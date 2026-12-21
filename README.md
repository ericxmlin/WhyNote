# WhyNote
Your personalized AI-driven mistake book.

**[在线体验 WhyBook Demo →](https://ericxmlin.github.io/WhyNote/)**　手机或电脑浏览器直接打开，无需注册或安装 Node.js。

任选一道代数、AP 物理或 AP 化学例题，查看出错的第一步和原因，再点 **Try again** 重做。三道例题均使用预设解析，不调用实时 AI。收藏和重做进度只保存在当前浏览器中。

这个仓库存放 **WhyBook V1.0** 的完整源码。项目含网页、iOS 和 Android 的构建配置、AI 服务端、数据库迁移、测试和设计资源。

## 从 GitHub 运行完整应用

安装 [Node.js 24 LTS](https://nodejs.org/) 和 Git 后，在终端运行

```sh
git clone https://github.com/ericxmlin/WhyNote.git
cd WhyNote
npm ci
npm run dev
```

打开终端显示的本地地址即可试用。默认启用访客演示，使用示例解析，无需 API 密钥。

- 编译网页时执行 `npm run build`，随后执行 `npm start`。
- 生成单文件演示版时执行 `npm run offline`，再打开 `artifacts/WhyBook-Offline.html`。
- 要生成带下载页的完整演示包，先在干净的演示环境中完成以上两项构建，再用 Python 3 运行 `python3 scripts/package_release.py`。打包脚本从 Git 跟踪的文件中收集源码，结果保存在 `dist/downloads/`。发布前请核对配置与文件清单。
- 运行 `npm test` 检查核心逻辑，其他检查见[测试指南](docs/Testing.md)。启用云同步或真实 AI 时只需在本机填写配置。请勿提交任何真实密钥、学生资料或个人作答。

## 使用 WhyBook

**Every mistake has a why.**

WhyBook 帮学生保留题目与原来的解题过程，找到第一个有证据的错误，理解原因，再独立重做。应用界面、示例及 AI 反馈默认采用美式英语。导入的题目和学生作答保留原文。本文用中文介绍部署和使用。

## 试用离线版

1. 在本机生成离线版，或使用发布包中已生成的文件。电脑上用新版 Chrome 或 Edge 打开 `artifacts/WhyBook-Offline.html`。部分浏览器会限制本地文件的存储或相机权限，遇到这种情况请用下面的本机运行方式。无需注册或配置任何密钥。
2. **Recently Added** 的第一条是二次函数示例。打开后点第三行，查看为何顶点不在区间内。展开 **How to Fix It**，可继续查看端点计算。点 **Try Again** 输入另一份解答，确定改对后勾选 **Mark as corrected**，最后点 **Save attempt**。原始解答会保留在 **Original submission**。
3. 主页蓝色卡片点 **Import Photo** 选择已有图片。手机底栏正中的相机按钮用于拍照，宽屏通过顶部 **Scan** 使用相机。也可以点 **Enter Manually** 输入文字。每次录一题，最多五张照片，可分别指定题干、解题过程、学生答案和参考答案。
4. 通过四角裁剪、旋转及 **Smart Enhance** 检查图片。确认后可以手动补题，直接 **Save Without Analysis**。没有 AI 凭据时可以只存图片，软件不会配上无关示例。手打公式使用美元符号包围，如 `$x^2-4x+3$`。
5. **Notebook** 提供搜索、筛选、列表、图卡、批量收藏和删除。**Filters → Origin → My own** 只看个人题目。**Profile → Remove sample questions** 可以清空示例及其笔记，个人题目不受影响。
6. **Profile → Learning setup** 可重新设置课程和年级。也可在网页地址末尾加 `#setup`，在全新浏览器中直接打开欢迎页。正式模式和原生应用首次启动会进入引导。**AI preferences** 提供三种解释方式、隐藏答案与增强对比选项。
7. 周进度从设备本地时间星期一零点算起。以当前课程体系本周新录入的个人题目为分母，状态手动设为 **Corrected** 的题目为分子。浏览解析、做示例或只提交一次重做都不会提高这个比例。

## 在电脑上运行已构建的网页

安装 [Node.js 24 LTS](https://nodejs.org/)。在包含 `package.json` 和已构建的 `dist` 文件夹的项目根目录打开终端。使用发布包时已包含这些文件，直接执行

```sh
npm start
```

保持窗口打开，访问 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。结束时按 Ctrl+C。此服务仅限本机访问。如需用手机测试局域网、制作 APK 或生成 iOS 工程，请读 [真机与构建指南](docs/Mobile.md)。

**数据位置**　在线演示、本地 HTML、本机服务器和手机原生应用使用各自的本地存储。访客数据不会自动迁移。相同网址、浏览器配置和设备下刷新可恢复。隐私模式、清理站点数据、重置应用或卸载都可能丢失记录。源码包不包含使用者的题目或账号。

## 继续开发

安装 Node.js 后，打开项目目录，运行以下命令。首次安装需要联网。

```sh
node --version
npm --version
npm ci
npm run dev
```

使用终端显示的 Local 地址。修改源文件后自动刷新。停止后可执行 `npm run build` 重新生成 `dist`，执行 `npm run offline` 更新离线 HTML。前端配置有变时也要重新构建。即使开发环境已连接真实服务，单文件版也固定使用本地访客模式。

### 项目结构和关键选择

| 模块 | 代码及职责 |
| --- | --- |
| 应用与导航 | `src/main.tsx` 处理标签、录题、相机与弹窗。Web 首次打开直接展示首页，避免在试用前必须注册 |
| 界面 | `src/screens/` 和 `src/components/` 使用 React、TypeScript、Lucide、KaTeX、Inter，支持暗色、安全区和减少动效 |
| 本地状态 | `src/library.ts` 通过 Zustand 和 IndexedDB 管理按账号隔离的资料、草稿、错题与删除标记。重做单独追加 |
| 课程 | `src/curricula/` 定义 64 门预设课、年级和版本。另可建自定义课。四门重点 AP 课程配有专门指导 |
| 资源 | `src/locales/en.json` 与 `en-US.json` 保存导航文案与以英文原文为键的 i18next 词库。新文案用 t 函数，运行 `npm run locales` 更新。示例题正文在课程目录 |
| 图片 | `src/services/image.ts` 完成本地边界检测、透视变换、纠偏、降噪及增强。保留经方向归一化、缩放和压缩的未裁剪图与处理图，不做生成式补画，不抹除笔迹 |
| 模型 | `src/services/ai.ts` 只连自己的受保护 API。`server/` 保存提示词、提供商适配、Zod 校验与证据规则 |
| 同步 | `src/services/cloud.ts` 与 `supabase/migrations/001_whybook.sql` 提供用户、题目、媒体索引、使用记录、行级权限与私有对象存储 |
| 品牌与移动端 | `public/` 包含蓝绿折页 W 矢量标志、插画、头像及 180、192、512、1024 像素图标。修改 `public/logo.svg` 后运行 `npm run icons` 即可同步浏览器标签、主屏幕图标和带安全边距的 PWA 图标 |

我们选用 React Web 与 Capacitor 7，让网页、单文件版和移动端共用同一套裁剪、公式渲染及数据逻辑。这样浏览器无需 Expo Go，手机应用可以调用系统相机和照片选择器。iOS、Android 工程按需由 Capacitor 生成。此版本使用 WebView 和 IndexedDB，未使用 Expo Router 或原生 SQLite。

### 从演示版启用云端和真实分析

- **完整应用的访客模式**　不用准备任何配置。九道英文样题附有独立的作答和分析，全部标注为 **Sample AI Analysis**。微积分题包含一种正确解法。新上传的图片只能手动整理。
- **账号和同步**　先读 [Supabase 配置](docs/Supabase.md)，在独立测试项目运行 SQL，设置邮箱回跳和前端 `.env.local`。账号登录后可选择复制访客题目。数据库以用户和题目 UUID 组成联合主键，题目中的课程快照、步骤、笔记、重做保存在 JSONB，图片通过私有桶关联。同步会校验归属，按 ID 合并重做，普通冲突按更新时间处理。
- **真实 AI**　按 [AI 服务指南](docs/AI.md) 配置 `server/.env`，在另一个终端执行 `npm run api`，把前端 API 地址指向该服务并重启。登录后点 **Read Photos**，校对题干、识别不清的符号和逐行过程，再选择 **Analyze My Mistake** 或 **Get Solution**。若没有足够的作答证据，只提供一般指导。请勿把 AI 密钥或管理员密钥写进 VITE 变量、网页或安装包。
- **更多资料**　[课程和学术边界](docs/Curricula.md) · [Android 和 iOS](docs/Mobile.md) · [测试步骤及验收表](docs/Testing.md)。

## 当前状态与限制

- 已完成网页和离线访客流程、图像处理、英文引导、可交互示例、错题管理和重做。开发时使用 Node 24、Chromium，测试细节见验收表。
- 已实现真实接口、数据库迁移和权限策略。测试使用本地模拟服务与隔离数据库。未配置付费模型、线上 Supabase、真实邮件投递或多设备服务，不能据此保证真实识别精度。
- 自动检测适合清晰、背景有反差的纸面。复杂页面需手动调四角。分析步骤可点开看反馈，尚无可靠的笔迹区域坐标，无法直接跳到原图对应笔画。长时间、大量高分辨率图片可能触发浏览器配额。
- AP 信息采用一般学术主题和公开课程入口，未按指定年份的官方课程与考试说明逐条审核。WhyBook 独立于 College Board。模型解答可能有误，尤其要核对符号、单位、适用范围与证据。
- 已生成和同步两端原生测试工程。尚未编译、签名、安装到真机或提交商店。非公开发行版。
- 拍摄之前遮住姓名、学校、学号和考号。裁剪不会遮盖留存的原图。账号模式会同步原图和处理图，单独确认后才向第三方 AI 传送处理图和解题内容。未成年人使用前需与监护人确认。公开发布前应完成隐私、区域合规、安全与可访问性审查。

## 后续优先级

1. 使用获授权的匿名测试卷，针对识别不清、正确替代解法和缺失证据评估真实模型。引入可靠的步骤定位数据。
2. 验证真实邮件、双账号云端隔离、跨设备离线冲突恢复以及 iOS、Android 相机和容量边界。
3. 完成课程框架年度核对与隐私合规评审。再评估多语言、复习计划和错题导出等后续需求。

第三方库许可信息见 [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt)。
