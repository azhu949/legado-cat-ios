<p align="right"><strong>简体中文</strong> · <a href="README.en.md">English</a></p>

<p align="center">
  <img src="assets/images/legado-cat-icon.png" width="112" height="112" alt="阅读喵应用图标" />
</p>

<h1 align="center">阅读喵 · LegadoCat</h1>

<p align="center">
  <a href="#如何安装"><img src="https://img.shields.io/badge/iOS_%2F_iPadOS-16.4%2B-434D59?logo=apple&amp;logoColor=white" alt="iOS / iPadOS 16.4+" /></a>
  <a href="#本地开发"><img src="https://img.shields.io/badge/React_Native-Expo-087EA4?logo=react" alt="React Native · Expo" /></a>
  <a href="https://github.com/azhu949/legado-cat-ios/releases/latest"><img src="https://img.shields.io/github/v/release/azhu949/legado-cat-ios?logo=github" alt="最新版本" /></a>
  <a href="https://github.com/azhu949/legado-cat-ios/releases"><img src="https://img.shields.io/github/downloads/azhu949/legado-cat-ios/total?color=0D96F6" alt="发布附件总下载量" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-315C50" alt="MIT 许可证" /></a>
</p>

<p align="center">
  为 iPhone 和 iPad 打造的开源阅读器，兼容 Legado（开源阅读）书源和备份。<br />
  本地电子书、网络连载和 RSS 订阅，都能放进同一个书架。
</p>

<p align="center">
  <a href="https://github.com/azhu949/legado-cat-ios/releases/latest"><strong>下载 iOS 版（未签名 IPA）</strong></a>
  &nbsp;·&nbsp; <a href="#如何安装">如何安装</a>
  &nbsp;·&nbsp; <a href="#订阅应用源">订阅应用源</a>
  &nbsp;·&nbsp; <a href="#开始阅读">开始阅读</a>
  &nbsp;·&nbsp; <a href="#应用更新">应用更新</a>
  &nbsp;·&nbsp; <a href="CHANGELOG.md">更新日志</a>
  &nbsp;·&nbsp; <a href="#本地开发">本地开发</a>
</p>

<p align="center"><strong>浅色模式</strong></p>

<p align="center">
  <img src=".github/readme/ios-bookshelf-light.webp" width="30%" alt="浅色书架，显示最近阅读的《灯塔以北》、进度和书封" />
  <img src=".github/readme/ios-reader-light.webp" width="30%" alt="浅色阅读页，展示纸张主题、正文划线和页脚进度" />
  <img src=".github/readme/ios-profile-light.webp" width="30%" alt="浅色「我的」，展示阅读语录、书签和最近阅读" />
</p>

<p align="center"><strong>深色模式</strong></p>

<p align="center">
  <img src=".github/readme/ios-bookshelf-dark.webp" width="30%" alt="深色书架，显示最近阅读的《灯塔以北》、进度和书封" />
  <img src=".github/readme/ios-reader-dark.webp" width="30%" alt="深色阅读页，展示夜间主题、正文划线和页脚进度" />
  <img src=".github/readme/ios-profile-dark.webp" width="30%" alt="深色「我的」，展示阅读语录、书签和最近阅读" />
</p>

<p align="center"><sub>iOS 界面示意图 · 书架、阅读页与「我的」 · 书籍和阅读记录为示例</sub></p>

## 如何安装

阅读喵支持 **iOS / iPadOS 16.4 及以上版本**。发布页提供未签名的 IPA，需要用自己的 Apple 账户和侧载工具签名安装。第一次配置通常需要一台电脑。

| 你的情况                           | 推荐做法                                                            |
| ---------------------------------- | ------------------------------------------------------------------- |
| 第一次侧载，有 Windows 电脑或 Mac  | [用 Sideloadly 安装](#用-sideloadly-安装)，把 IPA 下载到电脑。      |
| 已装 SideStore 或 AltStore Classic | [订阅应用源](#订阅应用源)，在侧载工具里查看和安装新版。             |
| 想手动安装或应用源暂不可用         | [导入 IPA](#手动导入-ipa)，把安装包存到 iPhone 或 iPad 的「文件」。 |

**下载哪个文件？** 在[最新发布页](https://github.com/azhu949/legado-cat-ios/releases/latest)展开 **Assets**，选择 `LegadoCat-<版本号>-unsigned.ipa`。`Source code` 是项目源码，`source.json` 用于订阅应用源。

### 用 Sideloadly 安装

1. 在电脑上安装 [Sideloadly](https://sideloadly.io/)。用数据线连接 iPhone 或 iPad，解锁设备，按提示信任这台电脑。
2. 打开 Sideloadly，选中设备，把 IPA 文件拖入窗口，填写 Apple 账户，点击 **Start**。
3. 按提示完成验证。安装成功后，主屏幕上会出现「阅读喵」。

### 订阅应用源

> **可用时间**　当最新发布页的 **Assets** 中出现 `source.json` 后，下方地址即可使用。在此之前请[手动导入 IPA](#手动导入-ipa)。

复制下面的地址，在侧载工具中添加。这个应用源用于安装和更新阅读喵，阅读喵内的「书源」页只用于管理图书来源。

```text
https://github.com/azhu949/legado-cat-ios/releases/latest/download/source.json
```

1. 打开 SideStore 或 AltStore Classic，进入 **Sources**。部分版本的入口在 **Browse → Sources**。
2. 点 **＋**，粘贴地址，核对来源和应用名称后确认添加。
3. 在应用源中打开 **阅读喵 · LegadoCat**，按提示签名安装。使用 SideStore 时请连接 Wi-Fi 并开启本地 VPN，使用 AltStore Classic 时请保持 AltServer 运行。

### 手动导入 IPA

1. 先选一种工具。安装 SideStore 请看[官方指南](https://docs.sidestore.io/zh/docs/installation/prerequisites)。安装 AltStore Classic 请看 [Windows 指南](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows)或 [macOS 指南](https://faq.altstore.io/altstore-classic/how-to-install-altstore-macos)。
2. 使用 SideStore 时，连接 Wi-Fi 并按指南开启本地 VPN。使用 AltStore Classic 时，保持电脑上的 AltServer 运行，用数据线连接设备，或开启 Wi-Fi 同步并接入同一 Wi-Fi。
3. 打开侧载工具，点 **My Apps → ＋**，从「文件」中选择下载好的 IPA，按提示完成安装。

**首次打开**　如果系统提示开发者不受信任，前往 **设置 → 通用 → VPN 与设备管理**，仅信任自己用于签名的账户。如果系统要求开启开发者模式，前往 **设置 → 隐私与安全性 → 开发者模式**，按提示重启并确认。

## 开始阅读

**只想读本地书？** 直接导入 TXT 或 EPUB 就能开读，无需配置书源。

| 想读什么   | 从哪里开始                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 本地电子书 | 在 **书架 → ＋ → 导入 TXT / EPUB 文件** 中选书。TXT 可以按目录规则重新分章，EPUB 会保留原书排版。                                  |
| 在线连载   | 在 **书源 → ＋** 导入并启用可信的 Legado 书源，再到 **书城** 搜索书名或作者。支持文件、剪贴板、网址和扫码导入。                    |
| RSS / Atom | 打开 **我的 → RSS 订阅 → 管理订阅源**，添加订阅地址。文章加载后点 **转为书籍**，每篇文章就是一章。后续点 **同步新文章** 即可续读。 |

## 日常阅读

- **继续阅读**　在书架顶部点开最近读过的书，从上次停下的地方继续。想重读某一段，可以从「我的」里的书签或划线跳回对应章节。
- **追更与换源**　书城同时搜索多个书源，把同一本书的不同来源合在一起。遇到缺章，可以直接在阅读页换源。
- **离线阅读**　下拉书架检查更新，或开启启动时自动检查并缓存新章节。出发前，在书籍详情页点 **开始离线** 可缓存整本书。已缓存的章节也能导出为 TXT。
- **阅读字体**　在「阅读设置 → 字体」按需下载谷歌宋体（Noto Serif SC）、霞鹜文楷轻便版、马善政楷书或站酷快乐体。下载后点选即可离线使用。也可以导入自己的 TTF 或 OTF 字体，下载的字体不占用 20 个导入名额。
- **排版与翻页**　调整字号、行距和背景。支持上下滚动、普通翻页、仿真翻页、覆盖翻页、音量键翻页和自动阅读。
- **锁屏听书**　可选系统语音、Edge 在线语音、小米 MiMo 或自定义 HTTP TTS。调好语速，设置定时停止，锁屏后也能继续听。
- **小米 MiMo**　在 **我的 → 朗读引擎 → 小米 MiMo** 点 **获取**，登录[小米官网](https://mimo.mi.com/platform/console/api-keys)创建按量付费的 API Key，复制后回到应用粘贴。选好音色后可以先试听，再点 **保存并使用**。阅读页的朗读设置里也能切换音色。密钥保存在本机钥匙串，试听和朗读会向小米发送相应文字，可能产生费用。

## 书源与备份

**管理书源**　可以给书源分组、订阅更新，也可以在 **书源 → … → 批量测源** 中检查可用性。内置编辑和调试工具，支持 CSS、XPath、JSONPath、正则表达式和 JavaScript。部分规则会执行脚本，请只导入可信来源的配置。

**换机或恢复**　阅读数据保存在本机。在 **我的 → 系统设置 → 备份恢复** 中可以导出 ZIP 备份、从安卓端 Legado 备份恢复，或通过自己的 WebDAV 服务上传和恢复备份。

> 备份包含书架、书源、规则、阅读设置和划线。**本地 TXT / EPUB 原文件不在备份中**，换机时请单独保存并重新导入。

## 应用更新

> **升级前先[备份阅读数据](#书源与备份)，另存本地 TXT / EPUB 原文件。** 请保留旧版，尽量沿用原来的侧载工具、Apple 账户和应用标识覆盖安装。先卸载可能会丢失本机数据。

- **通过应用源更新**　在 SideStore 或 AltStore Classic 中刷新应用源，找到阅读喵，选择更新并按提示完成签名安装。
- **在阅读喵内下载**　打开 **我的 → 系统设置 → 关于我们 → 检查更新**。发现新版后，可先点 **查看更新日志**，再点 **下载 IPA**，在系统分享菜单中选 **存储到“文件”**。随后[手动导入 IPA](#手动导入-ipa)，或将文件传到电脑[用 Sideloadly 安装](#用-sideloadly-安装)。保存文件后还需要签名安装。

「更新提醒」默认开启，启动时会检查 GitHub 发布页，每个新版本只自动提醒一次。关闭提醒后仍可手动检查。

## 常见问题

**为什么装了几天就打不开了？**

免费 Apple 账户的签名通常 7 天后到期。如果已经过期，先确认原来的侧载工具能打开，再用同一账户重新签名并覆盖安装，保留设备上的阅读喵。

下次到期前，用 Sideloadly 重新签名，或在 SideStore / AltStore Classic 中点 [My Apps → Refresh All](https://faq.altstore.io/altstore-classic/your-altstore#my-apps)。这一步只给当前版本续期。要升级版本，请按[应用更新](#应用更新)操作。

**添加应用源或下载失败怎么办？**

在[发布页](https://github.com/azhu949/legado-cat-ios/releases/latest)确认 **Assets** 中有 `source.json`，并复制上方完整的订阅地址。如果仍无法添加，或应用内下载失败，可从同一页直接下载 IPA 手动安装。

**还在用 ReadFlow，怎么升级？**

v0.1.19 及更早版本的应用内下载沿用旧文件名。请先备份，再从发布页手动下载新版 `LegadoCat-<版本号>-unsigned.ipa` 覆盖安装。

**刚装好，怎么导入第一本书？**

在 **书架 → ＋** 中选择本地 TXT 或 EPUB 文件。想读网络连载或 RSS，请看[开始阅读](#开始阅读)。

## 本地开发

本项目仅支持 iOS。准备好 Node.js 22 和 npm，在仓库根目录安装依赖并启动开发服务器。

```bash
npm ci
npm start
```

用 iPhone 相机扫描终端中的二维码，通过 Expo Go 预览。要使用音量键翻页等依赖[本地原生模块](modules/)的功能，请在装有 Xcode 的 Mac 上构建 iOS 版。

```bash
npx expo prebuild --platform ios
npx expo run:ios
```

<details>
<summary>技术栈、代码入口与检查命令</summary>

项目基于 Expo、React Native 和 TypeScript，使用 Expo Router 管理路由、Zustand 管理状态、SQLite 存储本地数据。部分 iOS 界面使用 SwiftUI，阅读正文由 WebView 排版。

| 目录                                         | 内容                             |
| -------------------------------------------- | -------------------------------- |
| [app/](app/)                                 | 书架、书城、书源、我的与各级页面 |
| [src/features/reader/](src/features/reader/) | 阅读排版、翻页、划线和朗读       |
| [src/engine/](src/engine/)                   | 书源规则解析、脚本运行与网络请求 |
| [src/database/](src/database/)               | SQLite 表结构、迁移和数据访问    |
| [src/services/](src/services/)               | 书籍导入、更新、缓存与备份       |
| [modules/](modules/)                         | iOS 网络设置与音量键翻页         |

```bash
npm run verify        # TypeScript 类型检查和 ESLint
npm run format:check  # Prettier 格式检查
```

[iOS Unsigned IPA 工作流](.github/workflows/ios-unsigned.yml)打包后，用 [Python 脚本](.github/scripts/generate_source.py)从 IPA 生成仅包含本次版本的 `source.json`。两个文件会一起上传到 Actions 和 GitHub Release。

</details>

## 许可证

[MIT](LICENSE) © azhu949
