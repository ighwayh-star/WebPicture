# WebPicture

将本机图片设为网页背景的浏览器用户脚本，提供浮动控制面板快捷调整大小、透明度、位置。

## 功能

- **本地图片背景** — 选择本机图片设为网页背景，支持 JPG/PNG/GIF/WebP，动图自动播放
- **毛玻璃控制面板** — 粉色玻璃质感浮动面板，可拖拽移动
- **透明度控制** — 滑块调节背景透明度 (0-100%)
- **缩放控制** — 滑块调节背景缩放 (10-200%)
- **9 宫格位置** — 一键切换背景对齐位置
- **X/Y 偏移** — 滑块微调背景位置 (±500px)
- **鼠标滚轮** — 所有滑块支持滚轮调节，Shift 加速
- **隐藏/显示** — 一键隐藏面板为 24px 小圆点，点击恢复
- **持久化存储** — 所有设置自动保存，刷新页面不丢失
- **SPA 支持** — MutationObserver 监听页面导航，自动恢复

## 安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)
2. 点击 [webpicture.user.js](webpicture.user.js) → 原始视图 → 自动弹出安装页面
3. 或直接复制 `webpicture.user.js` 内容到脚本管理器中新建脚本

## 使用

1. 打开任意网页，右下角出现 WebPicture 面板
2. 点击「选择图片」上传本机图片
3. 使用滑块和位置按钮调整背景
4. 标题栏拖拽移动面板位置
5. 点击右上角「隐藏面板」可最小化为小圆点

**使用教程**：[Bilibili 视频教程](https://www.bilibili.com/video/BV13d5t6zEqo/)

## 技术

- 单文件 Tampermonkey 用户脚本
- `<img>` 元素渲染，支持 GIF 动画播放
- GM_setValue/GM_getValue 存储，localStorage 降级
- CSS backdrop-filter 毛玻璃效果
- MutationObserver SPA 兼容
- 最大图片文件 10MB
