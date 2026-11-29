# AI 面試教練

用說的和 AI 面試官進行一場模擬面試。目前有兩種情境：

| 情境 | 面試官 | 長度 | 內容 |
|---|---|---|---|
| 入學口試 | 口試委員 | 3 或 5 分鐘 | 自我介紹約一分鐘，再回答兩到三個一般性問題（不針對特定學校） |
| 求職面試 | 沈經理（HR 主管） | 10、15 或 20 分鐘 | 自我介紹、經歷與情境問題，最後可以反問 |

面試結束時，面試官會改用教練的身分給總評。使用者可以選擇錄下這次面試，結束後重播自己的表現。

本專案以 [`livekit-Gemini-live-chatbot`](../livekit-Gemini-live-chatbot)（LiveKit 官方範例 gemini-live-quickstart）為基礎改寫，規劃文件在 [`Pipecat-gemini-live-interview-coach/docs/面試教練系統規劃書.md`](../Pipecat-gemini-live-interview-coach/docs/面試教練系統規劃書.md)。

## 使用流程

1. **首頁**：選擇情境，填寫想讀的科系或應徵的職位，選擇面試長度，並決定要不要開攝影機、要不要錄影。
2. **面試**：面試官主動開場。畫面上方顯示剩下的時間和錄影狀態。按「結束面試」可以提早結束，面試官會先給總評。
3. **時間控制**：剩下約 45 秒時，面試官會在使用者這次回答完之後收尾；超過時間 30 秒仍未結束，就直接收尾。
4. **評分報告**：面試結束後按「查看紀錄」，系統會自動產生評分報告：總分與等級、各面向分數（可展開看每一項的依據）、做得好的地方、最優先的三個改進、逐題回饋與示範說法，以及說話時間、自我介紹長度、語速、贅字等數字。
5. **重播**：同一頁可以看錄影、看逐字稿（點時間可以跳到那一段），也可以下載報告、影片、逐字稿，或刪除紀錄。
6. **練習歷程**：首頁顯示每種情境歷次的總分折線圖（最近一次、最高、和第一次相比），也可以「匯出成績（CSV）」，用 Excel 開啟。

### 評分方式

評分項目依照規劃書第五節和第九節（入學口試：自我介紹 30%、回答內容 40%、表達方式 20%、鏡頭表現 10%；求職面試：回答內容 50%、表達方式 25%、互動表現 10%、鏡頭表現 15%）。沒有開攝影機（或開啟不到 20 秒）時，鏡頭表現不列入，其他面向按比例換算成 100 分。

- **需要判斷的項目**（例如切題程度、動機是否具體）：由 Gemini 文字模型依照每一項 1、3、5 分的標準評分，並寫出依據。逐字稿會送到 Google Gemini，但伺服器不保存。
- **可以量測的項目**（語速、贅字、自我介紹長度）：由程式依固定規則計分，每次結果一致。說話時間是在瀏覽器裡分析麥克風音量量出來的。
- **鏡頭表現**（視線與鏡頭、坐姿與穩定、視訊環境）：開攝影機時，瀏覽器每秒用 MediaPipe Face Landmarker 分析一張畫面，計算臉在畫面中的比例、臉朝向鏡頭的比例（左右、上下轉動都小於約 20 度）、構圖是否合適、頭部移動量和畫面亮度，再依固定規則計分。畫面不會上傳或保存，只保存這幾個統計數字；也不評論長相、服裝或情緒。
- 評分模型依序嘗試 `REPORT_MODEL`（預設 `gemini-3.5-flash`）、`gemini-3-flash-preview`、`gemini-3.5-flash-lite`，前一個忙線時自動換下一個。

## 資料存在哪裡

- **逐字稿和錄影只存在使用者自己的瀏覽器**（IndexedDB），不會上傳到伺服器。換裝置就看不到，清除瀏覽器資料就會消失，所以重播頁有「下載影片」和「下載逐字稿」按鈕。
- 錄影預設關閉，由使用者自己勾選；可以只刪除錄影、保留逐字稿，或整筆刪除。
- 錄影內容包括使用者的攝影機畫面（沒開攝影機時是一張「只錄聲音」的畫面）、使用者的聲音和面試官的聲音。
- 伺服器端（AI 代理）不保存任何內容。聲音和畫面會經過 LiveKit Cloud，並送到 Google Gemini 進行對話。

## 啟動

需要的設定檔（不在版本控制內）：

- `agent/.env.local`：`LIVEKIT_URL`、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET`、`GOOGLE_API_KEY`
- `frontend/.env.local`：同樣三個 LiveKit 設定、`AGENT_NAME=interview-coach`，以及評分報告用的 `GOOGLE_API_KEY`（可另外設定 `REPORT_MODEL`）

第一次使用先安裝套件。`pnpm install` 完成後會自動執行 `scripts/setup-mediapipe.mjs`，把 MediaPipe 的 WASM 檔複製到 `public/mediapipe/`，並下載臉部模型（約 3.7 MB）；這些檔案不放進 git。

```powershell
cd agent;    uv sync
cd ..\frontend; pnpm install
```

啟動與停止：

```powershell
.\start.bat           # AI 代理 + 網頁 + 公開網址（Cloudflare 臨時通道）
.\start.bat -Local    # 只在這台電腦使用：http://localhost:3000
.\stop.bat            # 全部關閉
```

公開網址每次啟動都不同，會顯示在視窗裡並複製到剪貼簿。瀏覽器只允許 HTTPS 網址或 localhost 使用麥克風和攝影機，所以給別人用時一定要用公開網址。

## 程式結構

| 檔案 | 作用 |
|---|---|
| `agent/agent.py` | AI 面試官：讀取設定、開場、計時收尾、提早結束（RPC `end_interview`），並用自己的 participant metadata 回報面試階段（`interview` → `feedback` → `done`）和結束時間 |
| `agent/scenarios.py` | 情境設定：面試官人設、流程、題型、時間選項、總評的說法 |
| `frontend/lib/scenarios.ts` | 首頁顯示的情境資料（要和 `scenarios.py` 一致） |
| `frontend/app/api/connection-details/route.ts` | 產生連線權杖，並把面試設定放進 participant metadata（伺服器端會再檢查一次） |
| `frontend/components/app/welcome-view.tsx` | 首頁：情境、設定、攝影機與錄影、我的練習紀錄 |
| `frontend/components/app/session-view.tsx` | 面試畫面：倒數計時、錄影標示、結束面試 |
| `frontend/components/app/review-view.tsx` | 重播頁：錄影、逐字稿、下載、刪除 |
| `frontend/lib/interview-recorder.ts` | 瀏覽器端錄影（畫布錄攝影機 + 混合雙方聲音） |
| `frontend/lib/practice-store.ts` | 練習紀錄的儲存（IndexedDB） |
| `frontend/lib/transcript-text.ts` | 逐字稿整理：去掉多餘空格、轉成台灣繁體中文 |
| `frontend/lib/speech-meter.ts` | 在瀏覽器量學生的說話時間和自我介紹長度 |
| `frontend/lib/report.ts` | 評分標準、量測項目的計分規則、總分計算 |
| `frontend/app/api/report/route.ts` | 評分 API：請 Gemini 依標準評分並寫逐題回饋（不保存） |
| `frontend/components/app/report-panel.tsx` | 評分報告的畫面 |
| `frontend/lib/camera-analyzer.ts` | 在瀏覽器分析攝影機畫面（MediaPipe），只留下統計數字 |
| `frontend/components/app/progress-chart.tsx` | 首頁的練習歷程折線圖 |

## 新增情境

1. 在 `agent/scenarios.py` 新增一個 `Scenario` 子類別和 `SCENARIOS` 的項目。
2. 在 `frontend/lib/scenarios.ts` 的 `SCENARIOS` 加上同樣的 key 和時間選項。
3. 在 `frontend/app/api/connection-details/route.ts` 的 `sanitizeSettings` 加上允許的時間選項。

## 已知的限制與注意事項

- **同一個 LiveKit 帳號裡的其他 AI 代理**：本專案用「指定名稱派工」（`interview-coach`）。如果同一個 LiveKit Cloud 帳號下，有其他專案的 AI 代理使用「自動派工」（沒有設定 agent name，例如 `livekit-Gemini-live-chatbot`），它們會加入每一個新的 room，面試時就會有兩個 AI 同時說話。所以測試時請先關掉那些專案，或把它們也改成指定名稱派工。
- **Gemini 3.1 不支援 `generate_reply`**：`gemini-3.1-flash-live-preview` 會忽略 LiveKit 的 `generate_reply`。本專案改用「送一段文字提示給模型」的方式讓面試官開場和收尾（`agent.py` 的 `prompt_model`）。這用到了 LiveKit Gemini 外掛的內部方法，升級 `livekit-plugins-google` 後要重新確認。
- **面試階段用 metadata 傳遞**：LiveKit 會用 participant attributes 回報 AI 代理的狀態，每次更新都會覆蓋其他 attributes，所以面試階段改用 participant metadata 傳遞。
- **面試官說話時不會被打斷**：為了讓總評能完整講完，Gemini 設定成 `NO_INTERRUPTION`，學生在面試官說話時開口，面試官不會停下來。學生停頓 1.2 秒才算回答結束。
- **面試官說話時，學生說的話會被忽略**：也不會出現在逐字稿裡，所以學生要等面試官說完再開口。
- **鏡頭表現的門檻是暫定的**：例如「臉朝向鏡頭」以轉動 20 度為界、構圖以臉的位置和大小判斷，正式使用前應該用真人影片校正。
- **說話時間是用音量估計的**：環境噪音大時可能高估說話時間，語速就會偏慢；語音辨識也可能漏掉「嗯」這類贅字。
- **iPhone Safari 的錄影**尚未實際測試。
