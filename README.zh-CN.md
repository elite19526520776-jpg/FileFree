# FileFree

[在线使用 FileFree](https://elite19526520776-jpg.github.io/FileFree/)

[English](README.md) · v0.1.0 · MIT

FileFree 是一款免费、开源的浏览器文件工具箱，适合日常图片和 PDF 处理。无需注册、后端、数据库、付费 API 或 API Key。

## 功能

- 批量压缩、调整尺寸和转换静态 JPG、PNG、WebP。可设置质量和目标大小，查看处理前后对比，并单独下载或打包下载。
- 合并 PDF、提取指定页面、逐页拆分、调整页面顺序或旋转。
- 按选定顺序将图片合成为一个 PDF。
- 清除原文件的 EXIF 元数据，用黑色实心矩形永久遮挡图片区域。
- 创建 ZIP。在浏览器缓存应用资源后使用离线功能，可在支持的平台安装。

界面支持简体中文和英文、浅色与深色主题、拖拽选择与键盘操作。

## 本地运行

安装 Node.js 22.12+（22.x LTS）或 24+。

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

Pages 工作流会自动设置仓库链接和部署子路径。自托管时以 HTTPS 托管 `dist/`，部署到子目录时在构建环境中设置 `BASE_PATH`，例如 `/filefree/`。可选设置 `VITE_GITHUB_URL` 指向仓库。生产构建包含项目许可证及第三方许可文本。

## 隐私及限制

输入和结果保留在浏览器内存。Cache Storage 仅保存应用资源，localStorage 仅保存语言和主题。应用无遥测、上传接口、广告或外链字体。静态托管服务可以记录普通资源请求。

- 图片功能需要支持 Worker、OffscreenCanvas 和 createImageBitmap 的现代浏览器。离线功能需要 HTTPS 或 localhost，且缓存可能被浏览器清理。
- 图片单个上限 24 MiB、8,192 像素边长及 2,400 万像素。PDF 单个上限 32 MiB，单份输入和合并输出均最多 300 页。每批输入最多 24 个、80 MiB。生成的内容也有大小限制，旧设备可用内存可能更低。
- 无损 PNG 达成目标大小主要依靠降低尺寸。目标大小可能无法达到，编码结果随浏览器不同。JPEG 的透明区域会填充白色。不支持动画图片。
- 不支持带打开密码的 PDF。编辑可能移除表单、链接、注释、书签和文档元数据，并使数字签名失效。页面编辑不是 PDF 安全净化工具。
- PDF 整理以页码和旋转角度表示页面。PDF 渲染、OCR 和二维码功能见[路线图](ROADMAP.md)。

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

请参阅[架构](ARCHITECTURE.md)、[贡献指南](CONTRIBUTING.md)、[安全报告](SECURITY.md)、[路线图](ROADMAP.md)、[更新记录](CHANGELOG.md)与[许可证](LICENSE)。
