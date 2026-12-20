# FileFree 手机客户端

FileFree 的 [网页版](https://elite19526520776-jpg.github.io/FileFree/) 和 PWA 继续可用。Android 和 iOS 用 Capacitor 加载同一套内置网页资源。扫描、OCR 和导出都在设备上完成。iOS 签名安装与续期由用户选择的安装工具处理。

## 识别与本地文档

Android 安装包内含 Tesseract、简体中文、繁体中文及英文语言文件，首次识别在设备上加载。iOS 安装包使用系统 Vision，不打包这组引擎和语言文件。两端均包含可搜索 PDF 字体。可搜索导出依赖识别行的坐标，编辑文字时请保持原行数。用另一款 PDF 阅读器检查文字检索和选区。系统字体、语言支持及设备内存可能影响结果。

仅在主动保存副本时，文档库会保存原图（含可能存在的照片元数据）、编辑参数和当前识别文字。用途水印只存在于证件合排导出件。文档库未加密，卸载、重签或清理数据前请将重要文档导出到应用之外。

## 快捷工作流与校对

在扫描中心选页后打开「快捷工作流」，可将选定页合排为证件、输出为图片或制作普通及可搜索 PDF。预设仅保存名称和参数，不包含文件、用途水印或识别内容。可在快捷工作流中导出或导入带版本号的 JSON 预设备份，导入会拒绝重复名称并限制文件大小。卸载可能清除预设。iOS 的逐行校对显示 Vision 首选识别结果的评分，Android 使用 Tesseract 行评分。低于 80 分时可跳转复核。分数仅供校对参考。

## 获取和校验安装包

在 [GitHub Releases](https://github.com/elite19526520776-jpg/FileFree/releases) 的对应版本下载以下资产。发布工作流会在两个安装包均构建通过后附加资产。

- `FileFree-v<版本>-ios-arm64-unsigned.ipa` 供 iPhone 和 iPad 自签。未签名包不能直接安装。
- `FileFree-v<版本>-android.apk` 供 Android 7.0（API 24）及以上设备安装。`-ephemeral.apk` 表示本次构建使用了临时签名。更新时如果签名不同，Android 要求先卸载旧版。先将需保留的文件导出到应用以外。
- `FileFree-v<版本>-source.tar.gz` 是同一 Git 标签的源代码。
- `SHA256SUMS.txt` 包含安装包和源码归档的摘要。在与归档同一目录执行下方命令，或在 Windows 比对各文件摘要和清单中的对应值。

```sh
shasum -a 256 -c SHA256SUMS.txt
```

```powershell
Get-FileHash .\FileFree-v0.7.0-ios-arm64-unsigned.ipa -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

Android 首次手动安装时，在系统提示中允许当前浏览器或文件管理器安装未知应用，然后打开 APK 安装。

## AltStore Classic 自签

1. 在电脑安装 AltServer，连接并信任 iPhone 或 iPad，按对应的官方步骤将 AltStore Classic 安装到设备。使用你自己的普通 Apple 账户。 [macOS 指南](https://faq.altstore.io/altstore-classic/how-to-install-altstore-macos) · [Windows 指南](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows)
2. 在设备上根据系统提示信任开发者，在要求时启用开发者模式。将校验过的 IPA 存入「文件」应用。
3. 打开 AltStore Classic，进入「My Apps」，点左上角「+」并选择 IPA。按界面提示完成个人签名和安装。
4. 免费个人签名通常每 7 天续期一次。在 AltServer 可连接时打开「My Apps」→「Refresh All」。Apple 对免费账户可安装的应用和 App ID 有数量限制。 [AltStore 续期说明](https://faq.altstore.io/altstore-classic/your-altstore)

## SideStore 自签

1. 按官方指南在电脑上用 iLoader 安装 SideStore，使用你自己的普通 Apple 账户。设备上安装 LocalDevVPN，按当前系统版本的提示完成信任和开发者模式设置。 [安装准备](https://docs.sidestore.io/docs/installation/prerequisites) · [安装和首次续期](https://docs.sidestore.io/docs/installation/install.html)
2. 在设备连接 Wi‑Fi 和 LocalDevVPN 后打开 SideStore，完成首次刷新。在「My Apps」点「+」，从「文件」选择校验过的 IPA。
3. 在签名到期前连接 Wi‑Fi 和 LocalDevVPN，通过 SideStore 刷新。Apple 的免费个人签名限制同样适用。 [SideStore 常见问题](https://docs.sidestore.io/docs/faq.html)

使用官方工具处理 Apple 登录和设备配对。请勿将账户密码、验证码、签名证书或配对文件发送给 FileFree 维护者，亦勿附在 GitHub Issues。FileFree 本身无需账号。文档处理可离线使用，签名安装和续期需按安装工具的要求联网。

## 构建和发布

使用 Node.js 22.13+ 或 24+。macOS 端使用 Xcode 26+；Android 端使用 JDK 21、Android SDK 36、用于编译的 Build Tools 35.0.0、用于签名的 Build Tools 36.0.0。构建脚本会从仓库根目录运行，并将产物放入 `artifacts/mobile/`。

```sh
npm ci
bash scripts/build-ios-ipa.sh
bash scripts/build-android-apk.sh
```

iOS 构建面向 `iphoneos` ARM64，工程最低部署版本为 iOS/iPadOS 15，包含 iPhone 和 iPad 设备家族。脚本验证平台、架构、设备家族、签名状态、归档布局及摘要。Android APK 经对齐、签名和签名校验，需使用更新的 Android System WebView 运行。启用兼容旧版的原地更新时，在 GitHub Actions 配置同一把自建 Android 私钥的 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEY_ALIAS`、`ANDROID_STORE_PASSWORD`、`ANDROID_KEY_PASSWORD`。使用密钥生成工具创建自己的签名密钥即可，无需购买证书。

在 GitHub Actions 手动运行 **Mobile packages** 可检查构建并下载本次工作流产物。推荐在发布前核对工作流提交与标签目标一致，校验两个安装包的 SHA-256，再将它们与同一提交的源码归档和 `SHA256SUMS.txt` 一起上传到草稿。发布时若已包含四项资产，工作流会跳过重复打包。也可以发布与 `package.json` 版本相同的空白 Release，让工作流从该标签构建并附加资产。配置使用公开仓库的标准 GitHub 托管运行器。 [GitHub 托管运行器计费](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)

## 验证记录

构建通过或浏览器测试通过都只证明对应的测试范围。自签安装和真机检查需另行记录设备、OS 版本、签名工具和结果。当前尚未完成 iPhone、iPad、Android 真机验证。推荐的最小验收流程如下。

1. 在 iPhone 和 iPad 自签安装，两台设备分别核对首次权限允许、拒绝后导入、VisionKit 连续扫描、相册和文件选择。
2. 用合成的简体中文、繁体中文和英文文档验证系统 Vision 实际识别。单页编辑后保存文字，在“文档文字”中识别剩余页，中途取消并继续。检查调序后复制和 TXT 导出的顺序及换页符。语言支持取决于系统 Vision。
3. 在飞行模式中导出两页 PDF，保存到「文件」，用系统阅读器检查页面顺序、画面和纸张规格。调用系统分享并确认文件能在接收方打开。
4. 在 Android 上检查全新安装、相机拒绝后导入、系统文件保存、系统分享和飞行模式导出。若使用稳定签名，验证覆盖安装。
