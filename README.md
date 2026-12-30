<h1 align="center">阅读喵 · LegadoCat</h1>

<p align="center">
  为 iPhone 打造的开源 iOS 阅读器，兼容 Legado（开源阅读）书源和备份。<br />
  本地电子书、网络连载和 RSS 订阅，都能放进同一个书架。
</p>

<p align="center">
  <a href="https://github.com/azhu949/legado-cat-ios/releases/latest"><strong>下载 iOS 版（未签名 IPA）</strong></a>
  &nbsp;·&nbsp; <a href="#开始阅读">开始阅读</a>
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

## 开始阅读

从 [最新发布页](https://github.com/azhu949/legado-cat-ios/releases/latest) 的 **Assets** 下载 `LegadoCat-*-unsigned.ipa`，用 AltStore 或 Sideloadly 签名后安装到 iPhone。

阅读喵原名 ReadFlow。v0.1.19 及更早版本安装后仍显示旧名称。旧版应用内下载使用旧文件名，升级到阅读喵时请从发布页手动下载安装包。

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
- **小米 MiMo**　在 **我的 → 朗读引擎** 点 [去小米官网获取 API Key](https://mimo.mi.com/platform/console/api-keys)。用小米账号登录，创建按量付费的 API Key（以 `sk-` 开头），复制后回到应用粘贴。选好音色后可以先试听，再点 **保存并使用小米 MiMo**。阅读页的朗读设置里也能切换音色。密钥保存在本机钥匙串，试听和朗读会向小米发送相应文字，可能产生费用。

## 书源与备份

**管理书源**　可以给书源分组、订阅更新，也可以在 **书源 → … → 批量测源** 中检查可用性。内置编辑和调试工具，支持 CSS、XPath、JSONPath、正则表达式和 JavaScript。部分规则会执行脚本，请只导入可信来源的配置。

**换机或恢复**　阅读数据保存在本机。在 **我的 → 系统设置 → 备份恢复** 中可以导出 ZIP 备份、从安卓端 Legado 备份恢复，或通过自己的 WebDAV 服务上传和恢复备份。

> 备份包含书架、书源、规则、阅读设置和划线。**本地 TXT / EPUB 原文件不在备份中**，换机时请单独保存并重新导入。

## 应用更新

在 **我的 → 系统设置 → 关于我们** 中可查看当前版本并手动检查更新。「更新提醒」默认开启，阅读喵会在启动时检查 GitHub 发布页，每个新版本只自动提醒一次。关闭提醒后仍可手动检查更新。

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

未签名 IPA 的构建和发布流程见 [iOS Unsigned IPA](.github/workflows/ios-unsigned.yml)。

</details>

## 许可证

[MIT](LICENSE) © azhu949
