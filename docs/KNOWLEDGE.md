# align-dial 專案知識庫

> 最後壓縮日期：2026-12-25（初版建立）
> 本檔為 `align-dial` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後建議 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 作為 `chroma-daily` 的親姊妹旗艦，用極簡無印良品低彩度質感與防手指遮擋的下半屏阻尼滾輪，把日常視覺校準（圓心、水平、等距、字距、重心）做成打開 1 秒就能玩、可分享瑞士海報戰績卡的靜態離線日測工具。

### 🏛️ 不可動憲法原則
- 下半屏精密阻尼滾輪單指操作，絕不讓手指遮擋上方對齊圖形。
- 零外部執行期 CDN、零廉價 emoji 圖示、等寬數字絕不抖動、資料只留本機瀏覽器。
- 每日 5 題採確定性種子（`YYYY-MM-DD`），自由練習與每日紀錄嚴格隔離。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- `2026-12-25`：「chroma-daily 的親姊妹旗艦：下半屏為精密阻尼滾輪（如老式相機鏡頭環，防手指遮擋視線），單指左右微調上方極簡幾何構圖（圓心偏移、水平傾角、三點等距、字距 Kerning、視覺重心）。每日 5 題（確定性種子），精確結算誤差（px／度）、30 天精度曲線與極簡瑞士海報風分享戰績卡，另附自由練習模式。」

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- `2026-12-25`｜**字距平衡（Kerning）為何不用系統字體**｜不同作業系統（Windows／iOS／Android／Linux）預設字型寬度與側邊距差異甚大，會導致同一題的「標準答案」隨裝置飄移。改採內建純幾何 SVG 筆畫字形與 12 切片等白面積光學剖面演算法，確保全球與離線版誤差一致｜未來若擴充字形可維持同套剖面函式。
- `2026-12-25`｜**`version.js` 不寫 `· Beta`**｜`webapp-kit` 的 `sw.js`、`prepare-preview.mjs`、`publish.mjs` 與 `verify.mjs` 均以正則嚴格解析 `const RELEASE = 'v001';`，故 Beta 標記只在介面 `#version` 與海報頁尾呈現 `v001 · Beta`。
- `2026-12-25`｜**錯誤自救不呼叫 `location.reload()`**｜`verify.mjs` 禁止 `offline.html` 出現 `location.reload`，改用 `location.replace(location.href)` 達成安全重載逃生出口。
- `2026-12-25`｜**海報 PNG 下載與 `offline.html` 零 `href=` 檢查**｜`verify.mjs` 與 `history.mjs` 檢查 `offline.html` 不可出現 `href=`/`src=`；JS 下載錨點改用 `setAttribute('href', dataUrl)`，說明底部公開目錄連結在 `tools/offline.mjs` 轉為純文字網址。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- `2026-12-25`｜題目初始偏移避開滾輪零點｜每題 `startOffset` 隨機排除接近 0 的小區間（如圓心 `[-21,-8] ∪ [8,21]`），避免使用者盲靠重設零點作弊。
- `2026-12-25`｜R053 分享鍵放主頁次列與結算卡｜屬測驗／成果型 App，高分享動機處皆直達；不影響主對齊舞台的安靜留白。
- `2026-12-25`｜阻尼刻度音與震動預設關閉｜尊重靜音環境與 R020，使用者於 `?` 開啟後才在使用者滑動事件內惰性建立 `AudioContext` 產生短音。
- `2026-12-25`｜18 語系一次備齊｜雖然 Beta 可暫緩多語，但一次備妥 18 語精簡字串與 `directory-names.json` 可直接完整通過 `verify.mjs` 與發布前驗證，無須跳過測試。

### 踩坑與解法（防重踩）
- `2026-12-25`｜`history.mjs` 儲存隔離正則會擋下任何非 `getItem/setItem/removeItem` 的裸 `localStorage` 字樣｜一律直接呼叫 `localStorage.getItem/setItem/removeItem` 並包 `try/catch`。
- `2026-12-25`｜`publish-app.mjs --publish --queue` 會設 `WEBAPP_DIRECTORY_QUEUE=1`｜專案 `tools/publish.mjs` 的 `syncDirectory()` 必須提前 `return`，否則會嘗試同步直呼 `public-directory.mjs` 搶 `webApps` 鎖 `[promote:global]`。
- `2026-12-25`｜範本 `tools/smoke.mjs:202` 對 `URL` 物件重複呼叫 `pathToFileURL(offlinePath)`｜GitHub Actions 執行 Playwright 煙霧測試時會拋出 `ERR_INVALID_ARG_TYPE`，已改為 `offlinePath.href` `[promote:global]`。

### 🚫 故意不做／已否決方案（Anti-Patterns）
- `2026-12-25`｜調整時即時顯示誤差數值｜會把純眼力測試變成看數字對齊，故作答期間僅顯示 `— px` / `— °`，鎖定後才揭曉誤差與輔助虛線。
- `2026-12-25`｜無聲音訊防休眠與外部字型 CDN｜違反 R020 與零 CDN 原則，一律禁用。

## 📥 第四層：近期討論收件區（待壓縮）

- `2026-12-25`｜首版 `v001 · Beta`（`789ddc2`）已建立 `peterkuo/align-dial`、推送 `main`、啟用 GitHub Pages（`status: "built"`），並以 `publish-app.mjs --publish --queue` 入列 `directory_queue`（`id: 4`）；隨後修復 `tools/smoke.mjs:202` 並同步更新文件推送。
