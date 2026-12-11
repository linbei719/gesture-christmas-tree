# Dear You · 冬日来信

这个仓库用 [SteinaGate/dear-you](https://github.com/SteinaGate/dear-you) 换掉了原来的花瓣手势树。页面仍由 GitHub Actions 发布到 `https://linbei719.github.io/gesture-christmas-tree/`，资源走相对路径，可以放在 `/gesture-christmas-tree/` 下面。

可编辑页是站点根目录。纯分享页在 `share/`，对方只能拆信、读贺卡、看树、重播、转动，并用手势。这一版没有照片，用的是默认贺卡文字。以后不想复制整站时，给 `share/?card=名字` 配上 `share/cards/名字.json` 即可换文字，以后也可以在同一份 JSON 里放照片。

手势沿用本仓库以前的 MediaPipe 设定：握拳聚成树，张开手掌散开，捏合看照片。模型、wasm 和 tasks-vision 在 `vendor/mediapipe/`，页面运行时不再请求 Google、jsDelivr 或 unpkg。点右下角「开启手势」后，预览小窗可以拖走，并且会躲开标题。捏合看到的照片画在画面中央，转动或拉近镜头之后仍留在屏幕上。

赠送版 HTML 会把文字和照片嵌进去。对方打开的是你的内容，不是空模板。这个静态站点不能替你保存上传的文件，所以不能生成一个让另一台手机扫开就看到照片的二维码。保存菜单里的「二维码」写了原因，以及阿里云 OSS、腾讯云 COS、七牛，或带服务端密钥的 Cloudflare Worker / LeanCloud 这些做法。不要把密钥放进这个公开仓库。

许可是混合的，只供个人、非商业使用。圣诞贺卡代码和画作是 PolyForm Noncommercial 1.0.0（christmas-cards © 2026 dongliang）。SteinaGate 的原创部分是 MIT。粉金树和参考树只保留原有声明，没有额外授权。MediaPipe 是 Apache 2.0。详见 `LICENSE`、`THIRD_PARTY_NOTICES.txt` 和 `third_party/`。

给想一起过圣诞的人，做一份属于你们的冬日来信。

把可以编辑的纸雕贺卡和粒子圣诞树放进同一个网页：写下祝福，调整树的颜色、光带和树顶，选择落雪或光点，再把这份心意保存下来。

A customizable Christmas card and WebGL particle tree, made to keep and share.

![银蓝落雪场景](docs/images/cover.png)

[在线体验（B站 Toy）](https://www.bilibili.com/toy/ODVlZ13grtV5rQkb/index.html)

## 可以做什么

- **写一张贺卡**：四套纸雕封面，编辑收件人、标题、正文、落款和日期。
- **装饰一棵树**：调整大小、颜色、光点、螺旋光带，以及星星、爱心或留空的树顶。
- **调整场景**：银蓝落雪、粉金光点两套预设；空中与地面效果、背景、薄雾、速度和风向均可修改。
- **挂上照片**：最多六张照片，可以配小字、排序和移除。
- **保存与赠送**：在电脑或手机浏览器中导出赠送版 HTML、可编辑 HTML、PNG 和样式参数。
- **沉浸欣赏**：音乐、暂停、重播与清屏；手机轻点屏幕、电脑按 Esc 可退出清屏。

赠送流程从火漆信封开始：拆封、取出贺卡、展开阅读，再由合上的贺卡化成光点，接到圣诞树从零展开的动画。

## 下载后部署

这是一个纯静态网站，部署后使用电脑或手机浏览器访问你的网站地址即可，无需账号、后端或数据库。

**直接部署**：在项目目录运行下面的构建，把 `dist/` 里的 `index.html`、`tree.html`、许可文件和 `vendor/` 一起上传。`index.html` 是完整编辑器，`tree.html` 是独立圣诞树；可以放在网站根目录或子目录中。手势文件必须和页面放在同一站点下。

**从源码构建**：下载或克隆源码，在项目目录中运行以下命令。构建需要 Node.js 22 或更高版本，首次安装依赖需要联网。

~~~sh
npm ci
npm run build
~~~

把生成的 dist/ 目录里的文件部署到静态网站空间即可。生产环境只需这些静态文件，不需要运行 Node.js。

需要生成同样的部署压缩包时，运行：

~~~sh
npm run package:web
~~~

输出为 release/DearYou-website.zip，并同步更新 downloads/ 中的部署包。

## 本地预览

先完成构建，再运行：

~~~sh
npm start
~~~

保持服务运行，在同一台电脑的浏览器访问：

~~~text
http://127.0.0.1:8789
~~~

这是指向当前设备的本地地址。手机访问已部署的网站时，请使用部署后的网站域名。

也可用浏览器直接打开 build/冬日来信.html 或 build/圣诞树-独立版.html，查看离线版本。

## 保存与隐私

编辑器、赠送文件内嵌代码、字体与图像，普通使用不需要外部接口。照片和信件在当前浏览器中编辑，导出后写入所保存的文件，不会上传到服务器。

HTML、PNG 和样式参数使用浏览器下载。手机浏览器可能直接下载，也可能打开文件预览，按浏览器提供的保存选项操作即可。浏览器草稿不等于永久备份，想长期保留请导出文件。

音乐默认开启；如果浏览器限制自动播放，会在首次点击后开始。

## 源码与检查

界面位于 template.html、style.css、app.js；渲染与赠送流程分别在场景、贺卡和转场模块中。third_party/ 保留素材、字体与相关源文件，research/ 保留构建必需的提取与适配脚本，presets/ 为默认展示参数。

先构建，再运行：

~~~sh
npm run check:mobile
npm run check:web
~~~

检查会启动独立的无头 Chrome/Chromium；可通过 CHROME_PATH 指定浏览器路径。自动检查覆盖手机布局、赠送流程、静态部署和文件导出，不能代替所有真机浏览器的实际验收。

## 许可

许可条款与相关声明见 [LICENSE](LICENSE) 和 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt)。
