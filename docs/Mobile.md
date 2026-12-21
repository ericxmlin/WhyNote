# 手机调试、Android APK 与 iOS 构建

WhyBook 使用 Capacitor 7。手机应用打包同一份 React 界面，通过系统相机和照片选择器取图。演示模式无需后端。下载源码后请先解压，在能看到 `package.json` 的目录打开终端。

## 1. 准备与快速试用

推荐安装 Node.js 24 LTS。安装时保留 npm。首次运行需要联网下载依赖。

```sh
node --version
npm --version
npm ci
npm run build
```

最后一条命令执行类型检查并生成 `dist/`。先不要配置任何密钥。想先看手机布局，可在可信任的家庭网络中临时运行下面的命令。

```sh
npm run preview
```

手机与电脑接入同一个 Wi-Fi，在手机浏览器打开终端输出的 **Network** 地址，保留其中的实际局域网 IP 和端口。`npm start` 只允许本机通过 4173 端口访问，手机测试请使用上面的 `npm run preview`。让预览窗口保持运行，测试结束后回到终端按 Ctrl+C。此方式会在局域网开放一个预览端口，请勿暴露到公网。

- 普通局域网 HTTP 地址适合测试页面、手动录题与图片导入。实时网页相机、剪贴板、安全摘要和离线缓存等能力通常需要 HTTPS。要验证系统相机，请用下方原生流程或可信 HTTPS 页面。
- 在 HTTPS 页面，可用 iPhone Safari 的“分享 → 添加到主屏幕”或 Android Chrome 的“安装应用”。离线测试前先联网加载一次，等网页资源缓存完成。
- 访客数据保存在当前浏览器或应用的 IndexedDB 里。电脑、手机、不同网址和原生安装包各有自己的存储空间。清理浏览器数据、清除应用数据或卸载可能丢失本机内容。请使用不含个人信息的练习题测试。

## 2. Android 真机调试

1. 在 Windows、macOS 或 Linux 上安装 [Android Studio](https://developer.android.com/studio)。用 SDK Manager 安装 Android SDK Platform 35、Build-Tools 35 和 Platform-Tools。让 Gradle 使用 JDK 21。首次演示可保留 `capacitor.config.ts` 里的 `com.whybook.study`。准备发布时应在首次生成工程前改成自己的唯一应用 ID。
2. 在项目根目录执行以下命令。已有 `android/` 目录时跳过第一行。

```sh
npx cap add android
npx cap sync android
npx cap open android
```

3. 等 Android Studio 的 Gradle 同步完成。提示缺 SDK 时，在 SDK Manager 安装提示的版本，检查 IDE 里的 SDK 路径和 Gradle JDK。
4. 在 Android 手机上打开开发者选项，启用 USB 调试。用可传输数据的线连接电脑，在手机上允许这台电脑调试。Android Studio 顶部选中手机和 `app`，点击运行按钮。也可在 Device Manager 创建带摄像头的模拟器，实拍仍要用真机复核。
5. 在手机里点底部中央的蓝色相机按钮，按提示点 **Open camera**，拍摄一道题并确认。然后测试取消、相册导入、旋转与裁剪、保存和重新打开。假如相机不可用，检查系统相机应用和设备限制。应用调用系统相机，默认不会把照片额外写回系统相册。
6. 若要检查界面，在电脑 Chrome 打开 `chrome://inspect/#devices`，选择调试版 WebView 的 Inspect。原生错误可在 Android Studio 的 Logcat 里查看。分享日志前请删除邮箱、令牌和题目内容。

修改网页代码或前端环境变量后，回到项目根目录运行 `npm run build` 和 `npx cap sync android`，再从 Android Studio 运行。若安装了两个平台，可以直接用 `npm run sync` 构建并同步两端。不要直接编辑原生工程里复制出来的 `public/` 页面，下次同步会覆盖这些文件。

### 调试 APK

完成 Android Studio 首次同步，确认环境中能找到 JDK 21 与 SDK。macOS 或 Linux 在项目目录执行以下命令。

```sh
cd android
./gradlew assembleDebug
```

Windows PowerShell 使用以下命令。

```powershell
Set-Location android
.\gradlew.bat assembleDebug
```

生成路径为 `android/app/build/outputs/apk/debug/app-debug.apk`。可复制到自己的测试设备安装，或在已授权的 USB 设备上执行 `adb install -r app/build/outputs/apk/debug/app-debug.apk`，此时终端应位于 `android/` 目录，且 Platform-Tools 已在 PATH 中。请保管好本机测试数据，签名不一致时不要直接卸载覆盖。

### 发布构建

在 Android Studio 中选择 **Build → Generate Signed Bundle / APK**。直接分发选择 APK，在 Google Play 提交新应用通常选择 Android App Bundle。创建或选用自己的密钥库，选 `release` 构建并保存签名文件。把密钥库、别名和密码放在独立安全位置，切勿提交到源码仓库。更新版本时递增 `android/app/build.gradle` 中的 `versionCode` 并更新 `versionName`。上架前核对商店当期目标 SDK、隐私申报和未成年人保护要求。

## 3. iOS 真机与归档

需要 Mac、支持目标 iOS 版本的 Xcode、Xcode 命令行工具和 CocoaPods。先打开 Xcode 完成首次组件安装。在终端执行 `xcodebuild -version` 和 `pod --version`。如已使用 Homebrew，可执行 `brew install cocoapods` 安装 CocoaPods。

1. 在 Mac 上的源码目录执行第 1 节的安装和构建命令。若计划签名，先为 `capacitor.config.ts` 的 `appId` 设置自己的 Bundle Identifier。再执行以下命令。已有 `ios/` 时跳过第一行。

```sh
npx cap add ios
npx cap sync ios
npx cap open ios
```

2. 默认是 CocoaPods 工程，手动打开时选择 `ios/App/App.xcworkspace`。在 Xcode 选择 App target，进入 **Signing & Capabilities**，启用自动签名并选择自己的 Team。个人真机调试可使用符合条件的个人开发团队，TestFlight 或正式分发需要 Apple Developer Program 资格。
3. 用数据线连接 iPhone，信任电脑，按系统提示开启开发者模式。在设备列表选择自己的 iPhone，运行 App。如果相机授权曾被拒绝，可从 iOS 设置里的隐私与安全性重新授权。模拟器适合检查布局和相册选择，无法替代相机实拍。
4. 修改网页代码后，执行 `npm run build`、`npx cap sync ios` 并重新运行。若提示找不到原生模块，先检查上次同步输出是否完成了 `pod install`。若本地 CocoaPods 索引过旧，可在 `ios/App/` 执行 `pod install --repo-update`，再打开工作区。
5. 发布前更新 Xcode 的 Version、Build 和签名设置，选择通用 iOS 设备，然后执行 **Product → Archive**。在 Organizer 中验证归档，选择 **Distribute App**，按签名与分发资格上传到 App Store Connect 或导出供已授权设备测试的安装包。先用 TestFlight 完成真实设备回归测试。

## 4. 图标、权限与服务器配置

- 品牌采用折页 W 标志。主图为正方形透明底的 `public/logo.svg`。网页、离线版的构建脚本会先运行 `npm run icons`，生成白底桌面图标、浏览器标签图标与带安全边距的 PWA 图标。iOS 使用 1024 像素的不透明方形图片，圆角由系统处理。

- 每次 Capacitor 同步后，`capacitor:sync:after` 自动调用 [scripts/native.mjs](../scripts/native.mjs)。它通过 `sharp` 从 `public/logo.svg` 和 `public/icon-1024.png` 生成 Android 多密度与自适应图标、iOS 1024 像素无透明通道图标及两端启动图。需要单独重建资源时，在根目录执行 `npm run native`。自定义图标请同步调整这两个源文件及脚本内的 SVG 图层规则。
- 脚本补齐 iOS `Info.plist` 里的相机、读取照片和添加照片用途说明，已有说明会保留。Android 使用 Capacitor Camera 7 的系统拍摄和选图能力，`saveToGallery` 为 `false`，无需额外索取整库读取或写入权限。脚本将模板的 `android:allowBackup` 设为 `false`。不同厂商的设备迁移行为仍需测试，应用未提供独立的本地加密。
- 原生目录由脚本创建，默认不进 Git。后续若要保留手改的原生代码、签名以外的工程配置或额外插件设置，请将变更纳入受版本管理的脚本，或调整 `.gitignore` 并有选择地跟踪工程文件。同步会重新生成图标和启动图片。
- 真实账号与 AI 服务分别见 [Supabase 教程](Supabase.md) 和 [AI 教程](AI.md)。手机网络中的 `localhost` 指向手机自身。把前端的 `VITE_AI_API_URL` 和 `VITE_SUPABASE_URL` 设为手机可访问的 HTTPS 地址，后端的 `AI_ALLOWED_ORIGINS` 保留 Android 的 `https://localhost` 和 iOS 的 `capacitor://localhost`。不要把 AI 密钥放进前端配置。邮箱验证和密码重置使用已加入白名单的 HTTPS Web 回跳地址，处理后手动回 App 登录。
- 先在照片上遮挡姓名、学校、考号，再导入。应用保留未经裁剪的原图副本，登录后同步可能上传该图。若文件无法读取，可先在系统里转成 8 MB 以内的 JPEG、PNG 或 WebP。Android 系统若在外部相机打开期间回收应用进程，尚未返回的图像可能需要重拍。
- 当前安装包使用设备自带 WebView。建议用已更新的 Android System WebView 或较新的 iOS 系统测试，模板声明的最低系统版本不等于全部 Web API 的可用范围。上线前还需复核弱网、低内存后台恢复、键盘安全区、暗色模式、权限恢复、日志脱敏、账号隔离和未成年人数据处理。

## 5. 新用户体验和验收

- 浏览器演示初次进入首页。要看欢迎页，在新的浏览器会话中打开网址末尾带 `#setup` 的页面，或从 **Profile → Learning setup** 进入。选择 **Get Started** 进入四步引导，也可点 **Continue as Guest** 保留预选课程。
- 依次选择课程体系、年级和课程，再用 **Finish setup** 保存。打开 **Profile → Courses** 调整某门课的年级，点击 **Done** 回到课程列表，再点击 **Save**。检查旧题的年级没有改变。点 **Profile → AI preferences** 设置默认讲解模式和增强对比度，再切换到某门课启用专属讲解偏好。
- 权限请求测试要覆盖首次允许、拒绝、撤销后重试、相机取消、选图取消。断网重启应用，检查已保存的题目、原图、笔记和重做记录。切换浅色和深色主题，调大字体，检查读屏顺序和键盘弹出后的按钮。
- 访客与样例可在没有外部服务时使用。账号登录、云同步、真实 AI 识别与诊断需要完成对应服务器配置。先用两个非生产测试账号及脱敏题目核验隔离策略。

## 6. 已验证范围

本次在 Linux 的隔离测试工程中执行了 Capacitor 7.6.11 添加 Android、添加 iOS、同步与重复生成资源。检查了测试网页资源复制、两个原生插件的发现、应用标识、Android 图标尺寸与备份设置、iOS 图标透明通道和三条英文用途说明去重。Linux 环境没有 Xcode 和 CocoaPods，CLI 跳过了对应的原生编译准备。没有在 Android SDK 或 Xcode 中实际编译、签名、安装或完成真机测试，交付包不含已签名 APK 或 IPA。
