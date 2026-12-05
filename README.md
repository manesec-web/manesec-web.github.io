# Mane's Web

簡約的靜態網站導航與專案入口頁（[https://manesec-web.github.io/](https://manesec-web.github.io/)），基於 **Vue 3 + Vite + TypeScript** 建置。  
網站設定、連結清單與建置期抓取的 GitHub Commit 更新紀錄會直接編譯進靜態 HTML，不依賴外部 UI 函式庫或執行期後端 API。

## 功能特色

- **資料驅動與建置期校驗**：[data/setting.json](data/setting.json) 與 [data/links.json](data/links.json) 在開發與建置時進行格式驗證，並內嵌至 `index.html`。
- **本地即時搜尋**：依標題、標籤、網址、簡介與分類名稱加權排序，支援多關鍵字 `AND` 匹配、子序列容錯與標題命中高亮；支援 `/` 快速聚焦搜尋框與 `Esc` 清空／失焦。
- **視圖與主題切換**：提供圖示（Icon）與列表（List）兩種版面，以及亮色／暗色／跟隨系統主題；使用者偏好儲存在瀏覽器 IndexedDB（`nav-preferences`）。
- **GitHub 更新紀錄時間軸**：建置時自動抓取項目對應 GitHub Repository 的最新 Commit，彙整於頁面底部（可透過 `GITHUB_TOKEN` 或 `GH_TOKEN` 提高 API 額度）。
- **響應式介面與統計整合**：自動適配桌面與行動裝置版面；手機端禁止任意縮放並於目前分頁直接跳轉連結，桌面端於新分頁開啟連結；支援選填 Google Tag Manager（`gtmId`）與 Google Analytics 4（`gaMeasurementId`）。
- **定時自動建置**：透過 GitHub Actions 在推送到 `main` 時，以及每小時，建置 `output/` 並用 GitHub Pages 發布。建置結果不寫回倉庫。

## 快速開始

### 環境需求

- Node.js 20+

### 安裝與常用指令

```bash
npm install
npm run dev      # 啟動開發伺服器
npm test         # 執行 Vitest 單元測試
npm run build    # 執行 vue-tsc 型別檢查並建置靜態檔至 output/
npm run preview  # 本地預覽建置結果
```

> **提示**：執行 `npm run build` 時若需抓取 GitHub Commit 紀錄並避免匿名 API 速率限制，可設定環境變數：
>
> ```bash
> GITHUB_TOKEN=your_token npm run build
> ```

## 設定與資料結構

### 網站設定：`data/setting.json`

| 欄位 | 必填 | 說明 |
| --- | --- | --- |
| `title` | 是 | 網站標題，同時用於 `<title>` 與頂欄左側顯示 |
| `logo` | 否 | 網站圖示與頂欄標誌路徑（相對路徑或 `http`/`https` 網址，預設為 `./favicon.svg`） |
| `description` | 是 | 網站描述，寫入 `<meta name="description">` |
| `lang` | 是 | HTML 語系代碼（如 `zh-Hans`），寫入 `<html lang>` |
| `defaultTheme` | 是 | 預設主題：`light`、`dark` 或 `system` |
| `defaultView` | 是 | 預設視圖模式：`icon` 或 `list` |
| `searchPlaceholder` | 是 | 搜尋輸入框提示文字 |
| `gtmId` | 否 | Google Tag Manager 容器 ID（格式 `GTM-XXXX`） |
| `gaMeasurementId` | 否 | Google Analytics 4 評估 ID（格式 `G-XXXX`） |

### 連結資料：`data/links.json`

| 欄位 | 必填 | 說明 |
| --- | --- | --- |
| `categories[].id` | 是 | 分類識別碼（須全域唯一） |
| `categories[].title` | 是 | 分類顯示名稱 |
| `categories[].items` | 是 | 連結項目陣列（空分類不會於畫面顯示） |
| `items[].id` | 是 | 連結識別碼（須全域唯一） |
| `items[].title` | 是 | 連結標題 |
| `items[].url` | 是 | 目標網址（須為 `http://` 或 `https://`） |
| `items[].description` | 是 | 簡介文字（可為空字串 `""`） |
| `items[].icon` | 是 | 圖示網址（可為空字串 `""`，為空或載入失敗時顯示首字圖示） |
| `items[].tags` | 是 | 標籤字串陣列（可為 `[]`） |
| `items[].github` | 否 | 對應的 GitHub Repository 網址（須為 `http://` 或 `https://`） |
| `items[].commitLog` | 否 | Commit 更新紀錄來源網址（須為 `http://` 或 `https://`） |
| `items[].badge` | 否 | 狀態標示文字（如 `Beta`，可省略或為空字串） |

## 專案結構

```text
.
├── .github/workflows/static.yml   # GitHub Actions 定時建置與 Pages 部署工作流程
├── data/
│   ├── setting.json               # 網站全域設定
│   └── links.json                 # 分類與連結清單資料
├── public/                        # 靜態資源（.nojekyll、favicon.svg、logo.png）
├── src/
│   ├── components/                # Vue 介面元件（TopBar、SearchBox、CategoryBlock、ChangelogBlock 等）
│   ├── model/                     # 純資料型別、校驗、搜尋與時間軸邏輯及單元測試
│   ├── analytics.ts               # GTM / GA4 腳本產生器
│   ├── device.ts                  # 裝置類型偵測與行動端防縮放處理
│   ├── githubCommits.ts           # 建置期 GitHub Commit 抓取邏輯
│   ├── preferences.ts             # IndexedDB 偏好讀寫
│   ├── App.vue                    # 頁面主殼
│   ├── main.ts                    # 應用程式進入點
│   └── styles.css                 # 主題變數與全域樣式
├── output/                        # 靜態建置輸出目錄
├── index.html                     # HTML 樣板
├── package.json
├── tsconfig.json
└── vite.config.ts                 # Vite 設定與資料校驗／HTML 注入外掛
```

## 自動化部署

[.github/workflows/static.yml](.github/workflows/static.yml) 設定了定時與手動觸發建置流程：

- **觸發時機**：推送到 `main`、每小時第 25 分鐘 UTC（`25 * * * *`），或於 GitHub Actions 頁面手動觸發（`workflow_dispatch`）。
- **建置流程**：檢出程式碼、安裝相依套件、帶入 `secrets.GITHUB_TOKEN` 執行 `npm run build`。產物留在 runner 的 `output/`。
- **發布**：把 `output/` 上傳為 Pages artifact，再由 `actions/deploy-pages` 部署。不把編譯結果 commit 回倉庫。

## 技術棧

- [Vue 3](https://vuejs.org/)
- [Vite](https://vite.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Vitest](https://vitest.dev/)
