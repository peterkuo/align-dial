# 專案交接（align-dial）

## 目標與使用情境
- **Align Dial 視覺精度日測**（排程 #4/12，`chroma-daily` 親姊妹旗艦）：每日 5 題確定性種子視覺校準（圓心偏移、水平傾角、三點等距、字距平衡、視覺重心），下半屏精密阻尼滾輪防止手指遮擋視線，結算精確誤差（`px`／`°`）、30 天趨勢曲線與極簡瑞士海報 PNG 分享卡，另附自由練習模式。
- 主要裝置：全裝置通用（行動裝置單手直握優先，桌面支援滑鼠拖曳、滾輪、`← →`、`Shift` 微調、`Enter/Space` 鎖定與 `?` 說明）。

## 使用者已確認的偏好、專案例外及原因
- 使用者授權：一次完成實作、自動化驗收、本機 Git 提交、GitHub 建倉推送與 Pages 啟用（`v001 · Beta`）、公開目錄投遞佇列、收尾並自動 archive 本對話。
- **R053 分享歸類**：屬「成果／測驗型」工具，主頁次列常駐分享鍵（`#shareBtn`），每日結算卡另附複製戰績、原生分享海報 PNG（`#shareResultBtn`）與下載海報（`#downloadPosterBtn`）。
- **R042 署名與連結**：頂部同列純文字顯示 `v001 · Beta by TaiOne`（`dir="ltr"`、不可點擊）；說明頁底部附 `查看 TaiOne 的其他應用程式 ↗` 連向公開目錄。`offline.html` 轉為純文字網址 `peterkuo.github.io/webApps/` 以維持嚴格零 `href=`/`src=` 與歷史封存 CSP。
- **R020 音訊政策**：阻尼刻度音與微震動預設關閉，啟用後僅於使用者滑動刻度當下觸發短音，無任何背景或無聲音訊循環。
- **版號策略**：`version.js` 維持 `const RELEASE = 'v001';`，UI 與海報顯示 `v001 · Beta`。

## 檔案分工、資料保存、版本與快取機制
- 核心檔案：`index.html`、`style.css`、`app.js`、`locales.js`（18 語系完整）、`site.js`、`sw.js`、`download.js`、`versions.js`、`version.js`、`manifest.webmanifest`、`offline.html`、`icons/app-{180,192,512}.png`。
- 資料保存：`localStorage` 單一鍵 `align-dial:state:v1`（`schemaVersion: 1`，上限保留 120 天），所有存取包 `try/catch` 並直接呼叫 `getItem/setItem/removeItem` 以相容 `history.mjs` 隔離正則。
- 更新與快取：`sw.js` 採 `browser`（自動查版）與 `manual`（主畫面手動檢查更新）雙快取隔離，進行中每日回合時 `window.__alignDialInRound` 防止意外重載。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生完全獨立的 `offline.html`（零外部連結、零 CDN、內嵌完整樣式、18 語系與 MIT LICENSE）。
- 圖示由 `tools/icons.mjs` 原創生成；字距平衡字形為 `app.js` 內建幾何向量路徑，零第三方字型與圖片。
- 詳見 `docs/RIGHTS.md` 與 `LICENSE`。

## 本次更新的通用偏好與範本同步狀態
- 依據 2026-12-25 最新 `webapp-kit` 規範（含 `docs/TASTE.md` v1、`design.md` R034/R042/R053、`publishing.md` Beta 規則與 `--queue` 投遞箱）。
- `docs/WEBAPP-RULES.md` 與 `.webapp-kit` 已建立基準快照。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- 公開目錄：待 GitHub 建倉推送與 Pages 部署後以 `node tools/publish-app.mjs align-dial --publish --queue` 投遞佇列（不搶 `webApps` 鎖）。
- Local 測試清單：待驗收完畢後評估登記狀態。

## 本機預覽、測試、建置及發布指令
```powershell
node tools/icons.mjs
node tools/offline.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
發布與佇列（於 `C:\projects\webApp\webapp-kit`）：
```powershell
node tools/stability-lint.mjs align-dial
node tools/stability-smoke.mjs align-dial
node tools/publish-app.mjs align-dial --publish --queue
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/align-dial`（分支 `main`，Pages 來源 `main /`，`https_enforced: true`）
- 正式網址：`https://peterkuo.github.io/align-dial/`
- GitHub Pages 狀態：`pages build and deployment` 已成功（`status: "built"`）；公開目錄已入投遞佇列（`directory_queue id: 4`）。
- 本機環境註記：從目前主機直連 `*.github.io`（包含 `align-dial/` 與 `webApps/`）皆出現 TCP 連線逾時（`curl exit 28`），故正式站 HTTP 狀態待外部網路／手機實機二次開啟確認。

## 如何查核線上版本與本機待發布內容
- 正式站 `version.js` 應為 `const RELEASE = 'v001';`，首頁頂部顯示 `v001 · Beta by TaiOne`。

## 統計、搜尋驗證及索引狀態
- GoatCounter：`https://taione.goatcounter.com/count`，固定路徑 `/align-dial/`（僅正式站線上觸發，不送參數與操作資料）。
- Search Console：尚未設定專屬驗證標籤。

## 已測項目與結果、實機待測項目
- `node --test tools/verify.mjs`：19/19 PASS（18 語系、離線單檔、`sw.js` 雙快取、GoatCounter 範圍、安全區、`directory-names.json`、無孤兒控件）。
- `node tools/stability-lint.mjs align-dial`：0 error(s), 0 warn(s)。
- `node tools/stability-smoke.mjs align-dial`：5/5 gates PASS。
- 深度無頭瀏覽器互動煙霧測試（Edge CDP）：5 題每日流程（三點等距／水平傾角／字距平衡／視覺重心／圓心偏移）、阻尼滾輪拖曳與 `0.25×` 微調、`1080×1350` 瑞士海報 PNG 生成（176,942 bytes）、30 天 SVG 曲線、`localStorage` 重整還原、自由練習篩選不污染每日紀錄、桌面 `1280×800`＋手機直式 `390×844`＋橫式 `844×390` 無溢位、`de`/`ar`（RTL）無溢位、雙步重設與復原、`file://` 實開 `offline.html` 互動皆 PASS，0 `console.error`/0 `pageerror`。
- GitHub Actions `verify.yml`：修正範本 `tools/smoke.mjs:202` `pathToFileURL(offlinePath).href`（`offlinePath` 已是 `URL` 物件）導致的 `ERR_INVALID_ARG_TYPE`，已推送重跑。
- 實機待測：外部網路／手機實機開啟正式站、iPhone Safari 加入主畫面、頂部安全區清晰度、單手阻尼滑動手感、原生分享 PNG 海報與 Android Chrome 觸控震動。

## 已知限制與下一步
- `v001 · Beta` 已建倉推送至 GitHub Pages 並入 `webApps` 公開目錄佇列；後續由 `webApps` 專屬窗口執行 `directory-queue.mjs flush` 合併上線目錄，並依實機測試回饋決定何時移除 `Beta` 標記轉正。
