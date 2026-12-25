# align-dial 專案規則

此為獨立的 GitHub Pages Web App（公開路徑 `/align-dial/`，版本標記 `v001 · Beta`）。先讀相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節；無法存取時讀 [完整規則快照](docs/WEBAPP-RULES.md)。以繁體中文（台灣）溝通。

- 每次施工先依共用開工流程檢查規範更新，再依序閱讀 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先讀完第一、二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 工作區；預設嚴格隔離不讀其他專案。
- 收尾口令 `收尾` 依共用庫 `docs/KNOWLEDGE.md` 更新交接、知識、盤點工作區、釋鎖並提出共通規範建議。
- `version.js` 嚴格保持 `const RELEASE = 'v001';`（供 SW、`prepare-preview.mjs`、`publish.mjs`、`verify.mjs` 解析）；Beta 標記僅呈現在介面顯示與海報頁尾（`v001 · Beta`）。
- 嚴守零外部執行期 CDN、`offline.html` 零 `href=`/`src=` 與 `history.mjs` `localStorage` 隔離正則（一律直接呼叫 `localStorage.getItem/setItem/removeItem`）。
- 分享按鈕依 R053 歸類為「成果／互動／測驗型」：主頁次列常駐分享鍵，結算卡另提供複製戰績、原生分享海報與下載 PNG。
- 發布一律優先使用 `webapp-kit` 的 `node tools/publish-app.mjs align-dial --publish --queue`，避免併發搶 `webApps` 鎖。

## 本專案特有需求與設計原則

- **主視覺與質感**：對齊 `TASTE.md` 與 `chroma-daily` 親姊妹定位，無印良品低彩度紙感（`#f4f2ec` / `#2c4a3e` / `#c44a39`），零廉價 emoji 圖示，純向量 SVG 與等寬數字（`tabular-nums`）。
- **防遮擋人體工學**：操作區固定於下半屏阻尼滾輪（`#dialTrack`），搭配 `‹` / `›` 微步鍵與 `0.25×` 微調模式，單手大拇指滑動不遮住上方對齊圖形。
- **字距平衡（Kerning）確定性**：不使用系統字體算寬，採內建純幾何 SVG 筆畫字形（`GLYPHS`）與等白面積光學剖面演算法，確保跨作業系統與離線單檔完全一致。
- **音效與震動（R020）**：預設關閉；僅在用戶開啟偏好並主動操作滾輪時透過 Web Audio 產生 12ms 短暫機械刻度音，嚴禁任何無聲音訊防休眠循環。
