<h1 align="center">AI 面試教練：入學口試與求職面試的語音模擬面試</h1>

<p align="center">
  <b>中文</b> | <a href="README.en.md">English</a>
</p>

AI 面試教練讓使用者用說的，和 AI 面試官進行一場模擬面試。面試結束後，面試官會改用教練的身分給口頭總評，系統也會產生一份**評分報告**：總分、各面向分數與依據、最優先的改進建議、逐題回饋和示範說法。使用者可以選擇錄下面試，結束後重播自己的表現。

目前有兩種情境：

| 情境 | 面試官 | 長度 | 內容 |
|---|---|---|---|
| 入學口試 | 口試委員 | 3 或 5 分鐘 | 自我介紹約一分鐘，再回答兩到三個一般性問題（不針對特定學校） |
| 求職面試 | 沈經理（HR 主管） | 10、15 或 20 分鐘 | 自我介紹、經歷題、行為題、情境題，最後可以反問 |

## 示範影片

<p align="center">
  <a href="https://youtu.be/5sLs4_xVqns"><img src="https://img.youtube.com/vi/5sLs4_xVqns/hqdefault.jpg" alt="AI 面試教練示範影片" width="560"></a>
</p>

影片約 6 分鐘（[YouTube](https://youtu.be/5sLs4_xVqns)，或直接看 [docs/videos/ai-interview-coach-demo.mp4](docs/videos/ai-interview-coach-demo.mp4)）。前半段是一場完整的 3 分鐘入學口試（資訊工程）：開場、自我介紹、追問、教練總評、評分報告、錄影回放和練習歷程；考生的聲音是語音合成的。後半段用動畫和英文旁白（附字幕）說明系統架構、一場面試的流程、評分方式、鏡頭表現和資料存放。

## 主要功能

| 功能 | 說明 |
|---|---|
| 不用登入 | 打開網頁、選擇情境就能開始練習 |
| 即時語音面試 | 面試官由 Gemini Live 扮演，會主動開場、依照回答追問，並控制時間 |
| 時間控制 | 畫面顯示倒數計時；快到時間時，面試官會在這次回答後收尾，超時 30 秒就直接收尾 |
| 提早結束 | 按「結束面試」，面試官會先給總評再離開 |
| 評分報告 | 依評分標準給分，每一項都附依據；另有逐題回饋和示範說法 |
| 數據計分 | 語速、贅字、自我介紹長度由程式依固定規則計分，每次結果一致 |
| 鏡頭表現 | 開攝影機時，在瀏覽器分析視線、坐姿和光線構圖；畫面不上傳，也不評論長相 |
| 錄影重播 | 錄下自己和面試官的聲音與畫面，點逐字稿的時間就能跳到那一段 |
| 練習歷程 | 首頁顯示歷次總分的折線圖，可以匯出成績（CSV） |
| 資料只在自己的裝置 | 錄影、逐字稿和報告存在瀏覽器裡，可以隨時下載或刪除 |

## 操作畫面

下面是一位模擬考生練習「入學口試・資訊工程」的過程。考生的聲音是語音合成的。

**① 首頁**：選擇面試情境，填寫想讀的科系（或應徵的職位），選擇面試長度，並決定要不要開攝影機、要不要錄影。

![首頁](docs/images/01-home.png)

**② 面試中**：面試官說話時，中間的聲音波形會跳動。上方顯示剩下的時間和「錄影中」；開始的一分多鐘會提示自我介紹大約一分鐘就好。下方可以開關麥克風和攝影機，或按「結束面試」。

![面試中](docs/images/02-interview.png)

**③ 面試結束**：面試官給完總評後，畫面提示可以「查看紀錄」。

![面試結束](docs/images/03-done.png)

**④ 評分報告**：總分和等級，以及各面向的分數。點開一個面向，可以看到每一小項的分數和依據；標著「依數據計分」的項目是程式依固定規則算的。下面是做得好的地方和最優先的三個改進。

![評分報告](docs/images/04-report.png)

**⑤ 逐題回饋**：每一題的回答摘要、分數、做得好和可以改進的地方，以及一段改寫後的「示範說法」。示範說法只改寫考生自己說過的經驗，不會編造新的經歷。

![逐題回饋](docs/images/05-feedback.png)

**⑥ 練習歷程**：回到首頁，可以看到歷次總分的變化，以及每一次的練習紀錄。「匯出成績（CSV）」可以用 Excel 開啟。

![練習歷程](docs/images/06-progress.png)

報告頁的最上方是錄影重播（有勾選錄影時），最下方是完整的逐字稿；點逐字稿前面的時間，影片就會跳到那一段。也可以下載報告、影片和逐字稿。

## 系統怎麼運作

```mermaid
flowchart LR
    B["瀏覽器<br/>麥克風・攝影機"] <-->|聲音與畫面| LK["LiveKit Cloud"]
    LK <--> A["AI 面試官<br/>agent/agent.py"]
    A <-->|即時語音| G["Gemini Live<br/>gemini-3.1-flash-live-preview"]
    B -->|面試結束後送逐字稿| R["評分 API<br/>/api/report"]
    R -->|依評分標準評分| GT["Gemini 文字模型"]
    B -. 錄影、逐字稿、報告<br/>只存在瀏覽器 .-> DB[("IndexedDB")]
```

1. 使用者在首頁選好情境和設定，網頁向自己的伺服器要一張連線權杖，面試設定寫在權杖裡。
2. 瀏覽器和 AI 面試官都連到 LiveKit Cloud 的同一個 room。AI 面試官讀取設定，用 Gemini Live 進行面試，並負責開場、計時和收尾。
3. 面試中，瀏覽器在本機量測說話時間；開攝影機時，也每秒用 MediaPipe 分析一張畫面。
4. 面試結束後，瀏覽器把逐字稿送到評分 API，由 Gemini 文字模型依評分標準給分。可以量測的項目由程式計分，最後合成總分。

### 評分方式

| 情境 | 面向與權重 |
|---|---|
| 入學口試 | 自我介紹 30%、回答內容 40%、表達方式 20%、鏡頭表現 10% |
| 求職面試 | 回答內容 50%、表達方式 25%、互動表現 10%、鏡頭表現 15% |

- **需要判斷的項目**，例如切題程度、報考動機是否具體：由 Gemini 文字模型依照每一項 1、3、5 分的標準評分，並寫出依據。面試官問了卻沒有回答的題目會給低分。
- **可以量測的項目**，也就是語速、贅字和自我介紹長度：由程式依固定規則計分。說話時間是在瀏覽器裡分析麥克風音量量出來的。
- **鏡頭表現**，包括視線與鏡頭、坐姿與穩定、視訊環境：開攝影機時，瀏覽器每秒用 MediaPipe Face Landmarker 分析一張畫面，計算臉在畫面中的比例、臉朝向鏡頭的比例（左右、上下轉動小於約 20 度）、構圖、頭部移動量和亮度，再依固定規則計分。只保存統計數字，不保存畫面。
- 沒有開攝影機（或開啟不到 20 秒）時，鏡頭表現不列入，其他面向按比例換算成 100 分。
- 評分只供練習參考，不代表實際的口試或面試結果。

完整的評分標準和設計考量，見 [docs/面試教練系統規劃書.md](docs/面試教練系統規劃書.md)。

## 資料存在哪裡

- **錄影、逐字稿和評分報告只存在使用者自己的瀏覽器**（IndexedDB），不會上傳到伺服器。換裝置就看不到，清除瀏覽器資料就會消失，所以報告頁有下載按鈕。
- 錄影預設關閉，由使用者自己勾選。可以只刪除錄影、保留逐字稿，也可以整筆刪除。
- 伺服器端不保存任何內容。不過，面試中的聲音和畫面會經過 LiveKit Cloud 並送到 Google Gemini 進行對話，評分時逐字稿也會送到 Gemini。

## 安裝與啟動

### 需要準備的東西

| 項目 | 說明 |
|---|---|
| [LiveKit Cloud](https://cloud.livekit.io) 帳號 | 免費方案就可以用。建立專案後，可以拿到 `LIVEKIT_URL`、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET` |
| [Google Gemini API 金鑰](https://aistudio.google.com/apikey) | 面試（Gemini Live）和評分報告都會用到 |
| Python 3.11 以上和 [uv](https://docs.astral.sh/uv/) | 執行 AI 面試官 |
| Node.js 18 以上和 [pnpm](https://pnpm.io) | 執行網頁 |
| [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)（選用） | 讓別台電腦透過公開網址練習。Windows 用 `winget install Cloudflare.cloudflared` 安裝，不需要註冊帳號 |

### 步驟

**1. 下載專案**

```bash
git clone https://github.com/dr-chenglung/ai-interview-coach.git
cd ai-interview-coach
```

**2. 安裝 AI 面試官**

```bash
cd agent
uv sync
cp .env.example .env.local      # Windows 用 copy .env.example .env.local
```

打開 `agent/.env.local`，填入 LiveKit 的三個設定和 `GOOGLE_API_KEY`。

**3. 安裝網頁**

```bash
cd ../frontend
pnpm install
cp .env.example .env.local      # Windows 用 copy .env.example .env.local
```

打開 `frontend/.env.local`，填入同樣的 LiveKit 三個設定和 `GOOGLE_API_KEY`，`AGENT_NAME` 保持 `interview-coach`。

`pnpm install` 完成後會自動執行 `scripts/setup-mediapipe.mjs`，把 MediaPipe 的 WASM 檔複製到 `public/mediapipe/`，並下載臉部模型（約 3.7 MB）。這些檔案不放進 git。

**4. 啟動**

Windows 可以在專案最上層執行：

```powershell
.\start.bat           # AI 面試官 + 網頁 + 公開網址
.\start.bat -Local    # 只在這台電腦使用：http://localhost:3000
.\stop.bat            # 全部關閉
```

公開網址是 Cloudflare 的臨時通道（`https://xxxx.trycloudflare.com`），每次啟動都不一樣，會顯示在視窗裡並複製到剪貼簿。瀏覽器只允許 HTTPS 網址或 localhost 使用麥克風和攝影機，所以給別人練習時，一定要用公開網址。拿到網址的人都能使用，用完請執行 `stop.bat`。

其他作業系統請開兩個終端機，分別執行：

```bash
cd agent && uv run agent.py dev      # AI 面試官
cd frontend && pnpm dev              # 網頁
```

## 設定

| 設定 | 位置 | 說明 |
|---|---|---|
| `LIVEKIT_URL`、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET` | 兩邊的 `.env.local` | LiveKit Cloud 專案的連線資料 |
| `GOOGLE_API_KEY` | 兩邊的 `.env.local` | Gemini 金鑰 |
| `AGENT_NAME` | `frontend/.env.local` | 固定為 `interview-coach`，只派這個 AI 面試官進 room |
| `REPORT_MODEL` | `frontend/.env.local`（選用） | 評分用的模型，預設 `gemini-3.5-flash`；忙線時會自動改用 `gemini-3-flash-preview`、`gemini-3.5-flash-lite` |

### 新增情境

1. 在 `agent/scenarios.py` 新增一個 `Scenario` 子類別和 `SCENARIOS` 的項目，寫好面試官人設、流程和題型。
2. 在 `frontend/lib/scenarios.ts` 的 `SCENARIOS` 加上同樣的 key 和時間選項。
3. 在 `frontend/app/api/connection-details/route.ts` 的 `sanitizeSettings` 加上允許的時間選項。
4. 在 `frontend/lib/report.ts` 的 `RUBRICS` 加上這個情境的評分標準。

## 資料夾內容

| 檔案 | 作用 |
|---|---|
| `agent/agent.py` | AI 面試官：讀取設定、開場、計時收尾、提早結束（RPC `end_interview`），並用 participant metadata 回報面試階段 |
| `agent/scenarios.py` | 情境設定：面試官人設、流程、題型、時間選項、總評的說法 |
| `frontend/app/api/connection-details/route.ts` | 產生連線權杖，並把面試設定放進 participant metadata |
| `frontend/app/api/report/route.ts` | 評分 API：請 Gemini 依標準評分並寫逐題回饋（不保存） |
| `frontend/components/app/welcome-view.tsx` | 首頁：情境、設定、練習歷程、練習紀錄 |
| `frontend/components/app/session-view.tsx` | 面試畫面：倒數計時、錄影標示、結束面試 |
| `frontend/components/app/review-view.tsx` | 報告頁：錄影、評分報告、逐字稿、下載、刪除 |
| `frontend/components/app/report-panel.tsx` | 評分報告的畫面 |
| `frontend/components/app/progress-chart.tsx` | 練習歷程折線圖 |
| `frontend/lib/report.ts` | 評分標準、量測項目的計分規則、總分計算 |
| `frontend/lib/speech-meter.ts` | 在瀏覽器量說話時間和自我介紹長度 |
| `frontend/lib/camera-analyzer.ts` | 在瀏覽器用 MediaPipe 分析攝影機畫面，只留下統計數字 |
| `frontend/lib/interview-recorder.ts` | 瀏覽器端錄影（攝影機畫面加上雙方的聲音） |
| `frontend/lib/practice-store.ts` | 練習紀錄的儲存（IndexedDB）和成績匯出 |
| `frontend/lib/transcript-text.ts` | 逐字稿整理：去掉多餘空格、轉成台灣繁體中文 |
| `docs/videos/ai-interview-coach-demo.mp4` | 示範影片（和 YouTube 上的相同） |
| `docs/面試教練系統規劃書.md` | 規劃書：評分標準、設計考量、AI 與真人評分的比對方法 |

## 已知的限制

- **學生要等面試官說完再開口**：為了讓總評能完整講完，面試官說話時不會被打斷，這時學生說的話也會被忽略，不會出現在逐字稿裡。學生停頓 1.2 秒才算回答結束。
- **同一個 LiveKit 專案裡的其他 AI 代理**：本專案用指定名稱派工（`interview-coach`）。如果同一個 LiveKit Cloud 專案裡，還有其他使用「自動派工」的 AI 代理在執行，它們也會加入面試的 room，造成兩個 AI 同時說話。建議讓面試教練使用獨立的 LiveKit 專案。
- **Gemini 3.1 Live 不支援 `generate_reply`**：本專案改用「送一段文字提示給模型」的方式讓面試官開場和收尾（`agent.py` 的 `prompt_model`）。這用到了 LiveKit Gemini 外掛的內部方法，升級 `livekit-plugins-google` 後要重新確認。
- **評分的門檻是暫定的**：例如「臉朝向鏡頭」以轉動 20 度為界，語速以每分鐘 180 到 260 字為最佳。正式使用前，應該依照規劃書第十二節的方法，和老師或 HR 的評分比對後再調整。
- **說話時間是用音量估計的**：環境噪音大時可能高估說話時間；語音辨識也可能漏掉「嗯」這類贅字。
- iPhone Safari 的錄影功能尚未實際測試。

## 致謝與授權

- 本專案以 MIT 授權釋出，詳見 [LICENSE](LICENSE)。
- 本專案改寫自 LiveKit 官方範例 [gemini-live-quickstart](https://github.com/livekit-examples/gemini-live-quickstart)，原範例同樣採用 MIT 授權，原始授權條款見 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
- 即時語音面試使用 [Google Gemini Live API](https://ai.google.dev/gemini-api/docs/live)，即時影音傳輸使用 [LiveKit](https://livekit.io)。
- 鏡頭分析使用 [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)。
- 逐字稿的簡繁轉換使用 [opencc-js](https://github.com/nk2028/opencc-js)。
