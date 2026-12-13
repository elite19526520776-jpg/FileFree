# FileFree

[在线使用 FileFree](https://elite19526520776-jpg.github.io/FileFree/)

[English](README.md) · v0.4.0 · MIT

FileFree 是一款免费、开源的浏览器文件工具箱，适合日常图片和 PDF 处理。无需注册、后端、数据库、付费 API 或 API Key。

## 功能

- 在首页打开 **FileFree Scan**，拍摄文档或导入 JPG、PNG 和 WebP。检查并调整四角、校正透视、比较增强效果，再导出多页 PDF、JPG、PNG 或批量 ZIP。
- 在首页直接将 JPG、PNG、WebP 压缩到 50、100、200、500 KB 或自定义目标。高级工具支持批量压缩、调整尺寸、格式转换及处理前后对比。
- 合并、拆分和提取 PDF。整理工具支持 PDF.js 缩略图、放大预览、旋转、拖动排序和键盘上移／下移。
- 选择最多 40 页 PDF，按长边 720、1,440 或 2,400 像素导出 JPG、PNG，可单张或 ZIP 批量下载。
- 按选定顺序将图片合成为一个 PDF。
- 清除原文件的 EXIF 元数据，用黑色实心矩形永久遮挡图片区域。
- 创建 ZIP。在浏览器缓存应用资源后使用离线功能，可在支持的平台安装。

界面支持简体中文和英文、浅色与深色主题、拖拽选择与键盘操作。

## FileFree Scan 智能文档扫描

在 HTTPS 或 localhost 下开启摄像头。实时摄像头不可用时，可以使用系统相机或导入图片。摄像头切换与闪光灯取决于浏览器和硬件。离开扫描工作台或隐藏页面时，应用会关闭摄像头。

扫描会话最多容纳 16 页原图，总计 64 MiB。四角检测依赖纸张和背景对比，背景过浅或遮住边角时可以手动调整。浅色笔迹、印章和签名建议先使用原始图像或彩色文档滤镜，黑白模式会去除颜色。编辑保留原图，并支持撤销近期调整。

图像型 PDF 支持原始比例、A4、A5 和 Letter。PDF 大小目标适用于整个文件，图片大小目标适用于单张输出，以实际结果为准。系统分享仅在主动选择后将导出文件交给系统；不支持文件分享时可直接下载或打包为 ZIP。

## 手机客户端

“要导出的页面”留空时导出全部，也可输入 `3, 1-2` 按指定顺序导出 PDF 或图片。增删页面、调整顺序后会重置选择。

Android 与 iPhone、iPad 通过 Capacitor 复用同一套界面，均可调用系统保存和分享。iOS 接入 VisionKit 文档扫描和 Vision 本机 OCR，可在单页编辑中识别，也可批量识别剩余页面。取消后可在本次会话中继续。文字支持编辑、复制和导出 UTF-8 TXT，按扫描页列表排序，页间用换页符分隔。修改图像会清除该页文字，请在离开扫描工作台前导出。识别语言取决于系统 Vision。未签名 IPA 需个人签名安装。见[自签与构建指南](docs/MOBILE.md)及 [GitHub Releases](https://github.com/elite19526520776-jpg/FileFree/releases)。真机和个人签名流程待验证。

## 本地运行

安装 Node.js 22.13+（22.x LTS）或 24+。

```sh
npm ci
npm run dev
```

验证生产环境和离线功能：

```sh
npm run build
npm run preview
```

打开 Vite 显示的 localhost 地址。等页脚显示「已可离线使用」后断网重载。可通过「安装应用」或浏览器菜单安装。开发服务器不会注册 Service Worker。

## 部署到 GitHub Pages

1. 将项目推送到以 `main` 为默认分支的 GitHub 仓库。
2. 打开仓库的 **Settings → Pages**，选择 **GitHub Actions** 作为发布来源。
3. 新一次推送到 `main` 并通过 CI 后，Pages 工作流会构建并部署对应提交。首次发布也可在启用 Pages 后，从 **Actions → GitHub Pages → Run workflow** 针对 `main` 手动触发。
4. 打开部署任务给出的链接，等离线资源准备完成后进入一个工具并断网重载，验证实际部署。

Pages 工作流会自动设置仓库链接和部署子路径。自托管时以 HTTPS 托管 `dist/`，部署到子目录时在构建环境中设置 `BASE_PATH`，例如 `/filefree/`。部署自己的版本时，将 `SITE_URL` 设为包含子路径的完整公开地址，将 `VITE_GITHUB_URL` 指向仓库。构建会生成独立工具页、页面元数据、sitemap 和 robots.txt。爬虫只识别域名根目录下的 robots.txt，GitHub Pages 项目子路径的 sitemap 可在 Search Console 中提交。生产构建包含项目许可证及第三方许可文本。

## 隐私及限制

网页版将输入和结果保留在浏览器内存。Cache Storage 仅保存应用资源，localStorage 仅保存语言和主题。手机客户端在调用系统拍摄、识别、保存和分享时，会在应用私有空间临时存放文件。应用无遥测、上传接口、广告或外链字体。静态托管服务可以记录普通资源请求。

- 浏览器支持 Worker、OffscreenCanvas 和 createImageBitmap 时优先用 Worker 处理图片。图片 API 不可用时使用本地 HTML Canvas 兼容模式，上限 1,600 万像素。离线功能需要 HTTPS 或 localhost，缓存可能被浏览器清理。
- 图片单个上限 24 MiB、8,192 像素边长及 2,400 万像素。PDF 单个上限 32 MiB，单份输入和合并输出均最多 300 页。每批输入最多 24 个、80 MiB。生成的内容也有大小限制，旧设备可用内存可能更低。
- 无损 PNG 达成目标大小主要依靠降低尺寸。目标大小可能无法达到，编码结果随浏览器不同。JPEG 的透明区域会填充白色。不支持动画图片。
- 不支持带打开密码的 PDF。编辑可能移除表单、链接、注释、书签和文档元数据，并使数字签名失效。页面编辑不是 PDF 安全净化工具。
- 首次 PDF 预览或导出须联网加载渲染引擎。引擎、CMap 和字体资源按请求缓存，其他 PDF 可能用到尚未缓存的资源。部分嵌入图片编码或字体会影响预览保真度。预览不可用时仍可按页码整理。
- 移动端测试使用 Chromium 的 Pixel 配置和 WebKit 的 iPhone 配置，实体手机尚未验证。HEIC、PDF 压缩、二维码和 OCR 见[路线图](ROADMAP.md)。

## 技术架构与开发者集成

React 和 TypeScript 实现界面，Vite 和 Tailwind 构建静态资源，Worker 使用 Canvas 和 pdf-lib 处理文件。将 FileFree 的源码复制或链接到兼容 Vite 的项目后，可以独立引用核心模块：

```ts
import { processImage, mergePdfs } from './filefree/src/core';

const result = await processImage(photoBlob, {
  format: 'image/webp',
  quality: 0.85,
  targetBytes: 200_000,
});
console.assert(result.targetMet === (result.blob.size <= 200_000));

const merged = await mergePdfs([firstPdfBlob, secondPdfBlob]);
```

大量运算应放在模块 Worker 内。支持 Vite Worker URL 语法的构建工具可以复用 [Worker 适配器](src/work/run.ts)。核心模块目前以源码集成，尚未发布到 npm。

建议通过 [GitHub Issues](https://github.com/elite19526520776-jpg/FileFree/issues) 提交问题，附上 FileFree、浏览器版本及可公开的合成测试文件。

请参阅[架构](ARCHITECTURE.md)、[贡献指南](CONTRIBUTING.md)、[安全报告](SECURITY.md)、[路线图](ROADMAP.md)、[更新记录](CHANGELOG.md)与[许可证](LICENSE)。
