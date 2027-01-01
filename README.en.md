<p align="right"><a href="README.md">简体中文</a> · <strong>English</strong></p>

<p align="center">
  <img src="assets/images/legado-cat-icon.png" width="112" height="112" alt="LegadoCat app icon" />
</p>

<h1 align="center">LegadoCat · 阅读喵</h1>

<p align="center">
  <a href="#installation"><img src="https://img.shields.io/badge/iOS_%2F_iPadOS-16.4%2B-434D59?logo=apple&amp;logoColor=white" alt="iOS / iPadOS 16.4+" /></a>
  <a href="#local-development"><img src="https://img.shields.io/badge/React_Native-Expo-087EA4?logo=react" alt="React Native · Expo" /></a>
  <a href="https://github.com/azhu949/legado-cat-ios/releases/latest"><img src="https://img.shields.io/github/v/release/azhu949/legado-cat-ios?logo=github" alt="Latest release" /></a>
  <a href="https://github.com/azhu949/legado-cat-ios/releases"><img src="https://img.shields.io/github/downloads/azhu949/legado-cat-ios/total?color=0D96F6" alt="Total release asset downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-315C50" alt="MIT License" /></a>
</p>

<p align="center">
  An open-source reader for iPhone and iPad that supports Legado book sources and backups.<br />
  Keep local ebooks, web serials, and RSS feeds on one bookshelf.
</p>

<p align="center">
  <a href="https://github.com/azhu949/legado-cat-ios/releases/latest"><strong>Download for iOS (unsigned IPA)</strong></a>
  &nbsp;·&nbsp; <a href="#installation">Installation</a>
  &nbsp;·&nbsp; <a href="#subscribe-to-the-app-source">App source</a>
  &nbsp;·&nbsp; <a href="#start-reading">Start reading</a>
  &nbsp;·&nbsp; <a href="#app-updates">App updates</a>
  &nbsp;·&nbsp; <a href="CHANGELOG.md">Changelog (Chinese)</a>
  &nbsp;·&nbsp; <a href="#local-development">Local development</a>
</p>

<p align="center"><strong>Light mode</strong></p>

<p align="center">
  <img src=".github/readme/ios-bookshelf-light.webp" width="30%" alt="Bookshelf in light mode with book covers and reading progress" />
  <img src=".github/readme/ios-reader-light.webp" width="30%" alt="Reader in light mode with a paper background, highlights, and reading progress" />
  <img src=".github/readme/ios-profile-light.webp" width="30%" alt="Profile in light mode with a quote, bookmarks, and recent books" />
</p>

<p align="center"><strong>Dark mode</strong></p>

<p align="center">
  <img src=".github/readme/ios-bookshelf-dark.webp" width="30%" alt="Bookshelf in dark mode with book covers and reading progress" />
  <img src=".github/readme/ios-reader-dark.webp" width="30%" alt="Reader in dark mode with highlights and reading progress" />
  <img src=".github/readme/ios-profile-dark.webp" width="30%" alt="Profile in dark mode with a quote, bookmarks, and recent books" />
</p>

<p align="center"><sub>iOS previews of the bookshelf, reader, and profile with sample books and reading history.</sub></p>

## Installation

LegadoCat requires **iOS 16.4+** on iPhone or **iPadOS 16.4+** on iPad. The release contains an unsigned IPA. You'll need a sideloading tool and your own Apple Account to sign and install it. Initial setup usually requires a computer.

| Your setup                                            | How to install                                                                                            |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| New to sideloading, with a Windows PC or Mac          | [Use Sideloadly](#install-with-sideloadly). Download the IPA to your computer.                            |
| Already using SideStore or AltStore Classic           | [Subscribe to the app source](#subscribe-to-the-app-source) to find and install updates in the same tool. |
| Prefer a manual install, or the source is unavailable | [Import the IPA](#import-the-ipa-manually). Save it to Files on your iPhone or iPad.                      |

**Which file do I need?** Expand **Assets** on the [latest release](https://github.com/azhu949/legado-cat-ios/releases/latest) and choose `LegadoCat-<version>-unsigned.ipa`. The `Source code` archives contain the project files. SideStore and AltStore Classic use `source.json` to find releases.

### Install with Sideloadly

1. Install [Sideloadly](https://sideloadly.io/) on your computer. Connect your iPhone or iPad by USB, unlock it, and trust the computer when prompted.
2. Open Sideloadly, select your device, drag the IPA into the window, enter your Apple Account email, and click **Start**.
3. Complete the verification prompts. Look for **阅读喵** on your Home Screen when installation finishes.

### Subscribe to the app source

> **Availability** — The URL below will work once the latest release lists `source.json` under **Assets**. Until then, [import the IPA manually](#import-the-ipa-manually).

Copy this URL into your sideloading tool to install and update LegadoCat. The **Sources (书源)** tab inside LegadoCat is for books.

```text
https://github.com/azhu949/legado-cat-ios/releases/latest/download/source.json
```

1. Open **Sources** in SideStore or AltStore Classic. Some versions put it under **Browse → Sources**.
2. Tap **＋**, paste the URL, check the source and app name, and confirm.
3. Open **阅读喵 · LegadoCat** in the source and follow the prompts to sign and install it. For SideStore, connect to Wi-Fi and enable the local VPN. For AltStore Classic, keep AltServer running.

### Import the IPA manually

1. Set up one tool. Follow the [SideStore installation guide](https://docs.sidestore.io/docs/installation/prerequisites), or install AltStore Classic using the [Windows guide](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows) or [macOS guide](https://faq.altstore.io/altstore-classic/how-to-install-altstore-macos).
2. For SideStore, connect to Wi-Fi and enable the local VPN as described in the guide. For AltStore Classic, keep AltServer running on your computer. Connect by USB or enable Wi-Fi sync and join the same Wi-Fi network on both devices.
3. Open your sideloading tool, tap **My Apps → ＋**, select the IPA in Files, and follow the prompts.

**First launch.** If you see an untrusted developer warning, go to **Settings → General → VPN & Device Management** and trust only the account you used to sign the app. If prompted, turn on **Settings → Privacy & Security → Developer Mode**, restart your device, and confirm.

## Start reading

**Already have a book?** Import a TXT or EPUB file to start reading right away. You can skip book source setup.

The app's interface is in Chinese. The labels in parentheses match the controls you'll see on your device.

| What to read | How to get started                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local ebooks | Open **Bookshelf (书架) → ＋ → Import TXT / EPUB (导入 TXT / EPUB 文件)** and choose a file. You can adjust chapter detection for TXT files. EPUB books retain their original formatting.                                                         |
| Web serials  | Under **Sources (书源) → ＋**, import and enable a trusted Legado book source from a file, the clipboard, a URL, or a QR code. Search by title or author in **Bookstore (书城)**.                                                                 |
| RSS / Atom   | Open **Profile (我的) → RSS (RSS 订阅) → Manage feeds (管理订阅源)** and add a feed URL. Once the articles load, tap **Convert to book (转为书籍)**. Each article becomes a chapter. Tap **Sync new articles (同步新文章)** to pick up new posts. |

## Reading features

- **Resume reading.** Tap a recent book at the top of the bookshelf to continue where you left off. Open bookmarks or highlights in your profile to revisit a passage.
- **Follow ongoing series.** Search multiple sources at once. LegadoCat groups results for the same book so you can switch sources in the reader if a chapter is missing.
- **Read offline.** Pull down on the bookshelf to check for updates, or let the app check for and download new chapters at launch. Download a whole book from its details page. You can also export cached chapters as TXT.
- **Choose a font.** Under **Reading settings (阅读设置) → Fonts (字体)**, download Noto Serif SC, LXGW WenKai Lite, Ma Shan Zheng, or ZCOOL KuaiLe for offline use. You can also import up to 20 TTF or OTF fonts. Fonts from the built-in catalog don't count toward that limit.
- **Adjust the page.** Change the font size, line spacing, and background. Scroll vertically or turn pages with a slide, curl, or cover effect. You can also use the volume buttons or enable automatic page turns.
- **Listen with the screen locked.** Choose a system voice, Microsoft Edge online voices, Xiaomi MiMo, or a custom HTTP text-to-speech service. Adjust the speed or set a sleep timer.
- **Set up Xiaomi MiMo.** Open **Profile (我的) → Speech engines (朗读引擎) → 小米 MiMo** and tap **Get (获取)**. Sign in to [Xiaomi's developer portal](https://mimo.mi.com/platform/console/api-keys), create a pay-as-you-go API key, and paste it into the app. Preview a voice and tap **Save and use (保存并使用)**. You can change voices in the reader. The key stays in your device's Keychain. Previews and narration send the corresponding text to Xiaomi and may incur charges.

## Book sources and backups

**Manage sources.** Organize sources into groups, subscribe to updates, or check availability under **Sources (书源) → … → Batch test (批量测源)**. The built-in editor and debugger support CSS, XPath, JSONPath, regular expressions, and JavaScript. Some rules run scripts, so only import configurations you trust.

**Back up or switch devices.** LegadoCat stores reading data on your device. Under **Profile (我的) → System settings (系统设置) → Backup and restore (备份恢复)**, export a ZIP backup, restore a backup from Legado on Android, or upload and restore backups through your own WebDAV server.

> Backups include your bookshelf, sources, rules, reading settings, and highlights. **Original TXT and EPUB files are excluded.** Save them separately and import them again on your new device.

## App updates

> **[Back up your reading data](#book-sources-and-backups) before updating and save your original TXT and EPUB files separately.** Install over the existing app using the same sideloading tool, Apple Account, and bundle identifier whenever possible. Deleting the app first can erase your local data.

- **Update through the app source.** Refresh the source in SideStore or AltStore Classic, find LegadoCat, and choose the update. Follow the prompts to sign and install it.
- **Download from LegadoCat.** Open **Profile (我的) → System settings (系统设置) → About (关于我们) → Check for updates (检查更新)**. When an update appears, tap **View changelog (查看更新日志)** to review the changes. Tap **Download IPA (下载 IPA)** and choose **Save to Files** in the share sheet. To finish, [import the IPA](#import-the-ipa-manually) or transfer it to your computer and [install with Sideloadly](#install-with-sideloadly). Saving the file alone won't install the update.

Update reminders are on by default. LegadoCat checks GitHub Releases at launch and shows one automatic reminder per new version. You can still check manually if you turn reminders off.

## FAQ

**Why did the app stop opening after a few days?**

Signatures from free Apple Accounts typically expire after seven days. If yours has expired, make sure your original sideloading tool opens, then use the same account to sign and install LegadoCat over the existing copy.

Before the next expiration, sign the app again with Sideloadly or tap [My Apps → Refresh All](https://faq.altstore.io/altstore-classic/your-altstore#my-apps) in SideStore or AltStore Classic. This renews the installed version's signature. To get a newer version, follow [App updates](#app-updates).

**What if I can't add the source or download the update?**

Check that the [latest release](https://github.com/azhu949/legado-cat-ios/releases/latest) lists `source.json` under **Assets** and copy the full subscription URL above. If adding the source or downloading in the app still fails, download the IPA from the same release and install it manually.

**How do I upgrade from ReadFlow?**

ReadFlow v0.1.19 and earlier look for the old IPA filename. Back up your data, download `LegadoCat-<version>-unsigned.ipa` from the release page, and install it over ReadFlow.

**How do I get my first book?**

Open **Bookshelf (书架) → ＋** and select a local TXT or EPUB file. For web serials and RSS, see [Start reading](#start-reading).

## Local development

LegadoCat targets iOS and iPadOS. With Node.js 22 and npm installed, run these commands from the repository root.

```bash
npm ci
npm start
```

Scan the QR code in the terminal with your iPhone camera to preview the app in Expo Go. Features such as volume-button page turns use [local native modules](modules/) and require a native build on a Mac with Xcode.

```bash
npx expo prebuild --platform ios
npx expo run:ios
```

<details>
<summary>Tech stack, project structure, and checks</summary>

LegadoCat uses Expo, React Native, and TypeScript. Expo Router handles navigation, Zustand manages state, and SQLite stores local data. Some iOS views use SwiftUI. A WebView renders book content.

| Directory                                    | Contents                                                             |
| -------------------------------------------- | -------------------------------------------------------------------- |
| [app/](app/)                                 | Bookshelf, bookstore, sources, profile, and other screens            |
| [src/features/reader/](src/features/reader/) | Text layout, page turns, highlights, and narration                   |
| [src/engine/](src/engine/)                   | Source rule parsing, script execution, and network requests          |
| [src/database/](src/database/)               | SQLite schema, migrations, and data access                           |
| [src/services/](src/services/)               | Book imports, updates, caching, and backups                          |
| [modules/](modules/)                         | Native iOS modules for network settings and volume-button page turns |

```bash
npm run verify        # TypeScript checks and ESLint
npm run format:check  # Prettier check
```

The [iOS Unsigned IPA workflow](.github/workflows/ios-unsigned.yml) runs a [Python script](.github/scripts/generate_source.py) on the finished IPA to generate a `source.json` listing only that release. The workflow uploads both files to GitHub Actions and GitHub Releases.

</details>

## License

[MIT](LICENSE) © azhu949
