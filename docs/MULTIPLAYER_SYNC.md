# 《1951：被詛咒的麵包》線上聯機、公開大廳與快速配對部署指南

本專案採用「**前端靜態（GitHub Pages / Steam Electron / Tauri）＋ 獨立權威 WebSocket 後端（Cloudflare Workers Durable Objects / 本機 Node.js）**」分離架構：

- **零回歸保護**：維持 `100dvh` 單畫面鎖定、暗黑石板灰（`#1c2126`）／羊皮紙（`#d8ccb8`）／燈籠金（`#c59b5f`）無白邊風格、39 張卡圖原圖與「方案一」Lightbox 翻譯區、3D6 王炸（三個 6 直接通過）、古神狂信徒（任一調查員死亡即達標）、動態音頻、`繁 / 简 / EN` 三語切換，並保留本機離線／單人 AI 模式作為預設 fallback。
- **不指向 `github.io`**：前端偵測到位於 GitHub Pages 等靜態託管網域且未設定有效 `wss://` 後端網址時，絕不自動連向 `wss://<user>.github.io/ws`，改為提示填入已部署的 `wss://` 後端網址或切換至本機模式。

---

## 一、檔案結構總覽

```text
.
├── index.html                  # 預留 <meta name="ws-server-url" content="" /> 與版本快取防呆
├── css/styles.css              # 深色輸入框（零白底）、私人／公開／快速配對子分頁與 30 秒倒數條樣式
├── js/
│   ├── card-images.js          # 39 張原卡定義（同時相容瀏覽器與 Node/Cloudflare 模組匯出）
│   ├── i18n.js                 # 繁 / 简 / EN 三語字典（含聯機大廳、公開房、快速配對與錯誤提示）
│   ├── engine.js               # 共用核心規則工廠 createGameEngineInstance()（支援狀態序列化與遠端代理）
│   ├── ai.js                   # 共用智能 AI 工廠 createGameAIInstance(engine)
│   ├── net.js                  # 前端 WebSocket 客戶端（WS_SERVER_URL 解析、公開大廳、快速配對、seatToken 重連）
│   └── ui.js                   # 設定頁三大聯機模式介面、30 秒 AI 接管開局按鈕與牌桌同步渲染
├── server.js                   # 本機 HTTP + WebSocket 伺服器（零 npm 依賴，含 /api/health 與 /api/public-rooms）
├── server/
│   ├── ws-lite.js              # 零依賴 RFC 6455 WebSocket 協定實作
│   ├── snapshot-utils.js       # 共用純 JS 狀態拆分器（publicState/privateStateBySeat）、動作派發與快速配對演算法
│   └── room-core.js            # 本機 RoomSession + RoomRegistry（含公開大廳即時廣播與同語言快速配對）
├── cloudflare/
│   └── worker.js               # Cloudflare Workers + Durable Objects（LobbyRegistryDO + GameRoomDO，直接執行共用引擎）
└── wrangler.toml               # Cloudflare Workers Durable Objects 設定檔
```

---

## 二、WebSocket 事件協定清單（Protocol v1.1.0）

### 1. Client → Server
| 事件名稱 | 主要欄位 | 說明 |
|---|---|---|
| `LIST_PUBLIC_ROOMS` | `{ lang? }` | 查詢目前尚未滿員且未開局的公開等待房清單 |
| `CREATE_ROOM` | `{ playerName, maxPlayers, isPublic, lang }` | 建立私人房（`isPublic: false`）或公開房（`isPublic: true`），產生 6 碼房間碼 |
| `JOIN_ROOM` | `{ roomCode, playerName }` | 輸入 6 碼房號或從公開大廳加入房間 |
| `QUICK_MATCH` | `{ playerName, lang, maxPlayers }` | 優先配入同語言（`zh-Hant`/`zh-Hans`/`en`）未滿員公開房；無房時自動建立新公開等待房 |
| `RECONNECT_SEAT` | `{ roomCode, seatToken }` | 以 `localStorage` 保存的 `seatToken` 斷線重連並恢復原席位與手牌 |
| `CONFIGURE_ROOM` | `{ maxPlayers?, captainIndex?, isPublic?, lang? }` | 房主於開局前調整人數、隊長或公開設定 |
| `START_GAME`（別名 `START_MATCH`） | `{}` | 房主開局；空位自動由伺服器 AI 接管，並立即從公開大廳移除此房 |
| `MOVE_PLAYER` | `{ locationId }` | 移動至相鄰地點（伺服器校驗 AP、隊長禁入聖堂樓閣等） |
| `ROLL_3D6` / `ROLL_4D6_ALTAR` | `{}` | 伺服器權威擲骰（優先判定三個 6 王炸直接通過） |
| `APPLY_ROLL_CARD` / `RESOLVE_ROLL` | `{ ownerId, cardUid, payload }` / `{}` | 套用骰子調整卡或臨場支援卡，並完成最終檢定結算 |
| `DRAW_CARD` / `PLAY_CARD` | `{ cardUid, targetId?, extraChoice? }` | 伺服器權威抽牌（含弱點觸發分流）與主動出牌 |
| `SHARE_CLUE`（別名 `SUBMIT_CLUES` / `RESPOND_CLUE_REQUEST`） | `{ mode: 'request', contributions }` 或 `{ mode: 'respond', accept, reason }` | 發起階段線索上繳／向隊友索取線索，或由被索取隊友接受／拒絕（拒絕絕不扣資源） |
| `PICKUP_CLUES` / `CHRONICLER_ESCAPE` | `{}` | 拾取死亡隊友掉落線索／偏執的記錄者獨自逃離 |
| `CONFIRM_WEAKNESS` | `{}` | 僅限抽到弱點牌的席位本人送出確認（其他席位送出將回傳 `NOT_WEAKNESS_DRAWER`） |
| `RESOLVE_MODAL` | `{ modalType, ... }` | 結算階段翻牌確認、旅店檢視、鎮公所治療、鐘樓二選一、棄牌等 |
| `END_TURN` | `{}` | 結束當前回合並進入下一位調查員／伺服器 AI |
| `LEAVE_ROOM` / `PING` | `{}` / `{ ts }` | 主動離房（遊戲中離房轉 AI 接管）／心跳保活 |

### 2. Server → Client
| 事件名稱 | 說明 |
|---|---|
| `PUBLIC_ROOMS_LIST` / `PUBLIC_ROOMS_UPDATE` | 下發／即時推播所有未滿員、未開局的公開等待房清單（含房號、人數、語言標籤） |
| `ROOM_REDIRECT` | Cloudflare DO 模式下由 `LobbyRegistryDO` 導向專屬 `GameRoomDO(?room=XXXXXX)` |
| `ROOM_CREATED` / `ROOM_JOINED` | 回傳 `{ roomCode, seatId, seatToken, isHost, room }` |
| `LOBBY_UPDATE` | 房間席次、隊長與連線狀態更新 |
| `STATE_SYNC` | 依席位拆分下發 `{ seq, room, publicState, privateState }`（他人 `hand` 恆為 `[]`） |
| `WEAKNESS_DRAWN` | **僅送達抽牌者本人**：開啟阻斷確認視窗與恐怖音效 |
| `WEAKNESS_OBSERVER_NOTICE` | **送達非抽牌者**：僅顯示非阻斷預覽通知與輕提示音，無確認鍵、不卡回合 |
| `ROOM_EVENT` / `SEAT_STATUS` / `LEFT_ROOM` / `PONG` / `ERROR` | 廣播遊戲演出事件、席位斷線／重連／AI 接管狀態與權威錯誤碼 |

---

## 三、本機雙分頁測試指令（免安裝任何套件）

1. 在專案根目錄啟動本機 HTTP + WebSocket 伺服器（需 Node.js 18+）：
   ```bash
   node server.js
   ```
   預設啟動於 `http://localhost:8080`（WebSocket：`ws://localhost:8080/ws`）。
2. **測試私人房與 `?room=` 邀請連結**：
   - 分頁 A 打開 `http://localhost:8080` → 點「線上聯機・開房／配對」→「私人開房」→ 點「建立私人房」取得 6 碼房號與「複製邀請連結」。
   - 分頁 B 打開邀請連結（`http://localhost:8080/?room=XXXXXX`），確認自動填入 6 碼房號並按「加入房間」。
3. **測試公開大廳與即時移除**：
   - 分頁 A 切換至「公開房間」點「建立公開房」。
   - 分頁 B 切換至「公開房間」即立刻看到該房（含房號、`1/4`、`繁/简/EN` 標籤與「加入」按鈕）；開局後該房立刻從公開大廳消失。
4. **測試同語言快速配對與 30 秒 AI 接管**：
   - 分頁 A 切換至「快速配對」點「快速配對隊友」→ 自動建立公開等待房並開始 30 秒倒數；超過 30 秒未滿員即顯示「直接開局（空位由 AI 接管）」。
   - 若在 30 秒內分頁 B 以相同語言點「快速配對隊友」，將自動配入分頁 A 的房間！
5. **測試斷線重連**：
   - 遊戲開始後直接重新整理（F5）分頁 B，系統會以 `localStorage` 內的 `seatToken` 自動送出 `RECONNECT_SEAT` 恢復原席位與手牌。

---

## 四、免費部署後端至 Cloudflare Workers + Durable Objects（取得真實 `wss://` 網址）

Cloudflare Workers Free 方案已支援 SQLite Durable Objects（`new_sqlite_classes`），最適合搭配 GitHub Pages 免費上線：

1. **安裝或執行 Wrangler CLI 並登入 Cloudflare 免費帳號**：
   ```bash
   npx wrangler login
   ```
2. **在專案根目錄一鍵部署（讀取現成 [wrangler.toml](../wrangler.toml) 與 [cloudflare/worker.js](../cloudflare/worker.js)）**：
   ```bash
   npx wrangler deploy
   ```
3. **取得部署後的 `wss://` 網址**：
   部署成功後終端機會顯示類似：
   ```text
   https://cursed-bread-1951-ws.<你的子網域>.workers.dev
   ```
   你的正式 WebSocket 端點即為：
   ```text
   wss://cursed-bread-1951-ws.<你的子網域>.workers.dev/ws
   ```
4. **綁定到 GitHub Pages 與未來 Steam 打包**：
   - **方法 A（永久寫入網頁，推薦）**：打開 `index.html` 第 7 行，將 `wss://...` 填入：
     ```html
     <meta name="ws-server-url" content="wss://cursed-bread-1951-ws.<你的子網域>.workers.dev/ws" />
     ```
     commit 並 `git push` 後，所有打開 GitHub Pages 的玩家不需手動貼網址就能直接開房、瀏覽公開大廳與快速配對！
   - **方法 B（免改程式即時測試）**：直接在網頁線上聯機面板底部的「WS 後端網址」輸入欄貼上 `wss://...workers.dev/ws` 並按「套用」（支援寫入邀請連結 `?room=XXXXXX&ws=wss://...` 分享給朋友）。
   - **Steam（Electron / Tauri）打包**：在宿主視窗注入 `window.WS_SERVER_URL = 'wss://cursed-bread-1951-ws.<你的子網域>.workers.dev/ws'` 即可與網頁版玩家跨平台同房聯機。

---

## 五、替代後端方案（PartyKit / Socket.io）

- **PartyKit 部署**：由於 `server/snapshot-utils.js`、`js/engine.js` 與 `js/ai.js` 均為純 ES 模組工廠且無 Node 專用 API，可建立 `partykit.json` 並於 `onMessage` 呼叫 `dispatchAuthoritativeGameAction` 與 `buildPublicAndPrivateSnapshot`，執行 `npx partykit deploy` 取得 `wss://<project>.<user>.partykit.dev/parties/main/<roomCode>`。
- **Node.js + Socket.io 替代**：若自架 VPS（Render / Railway / Fly.io），可直接執行 `PORT=8080 node server.js`，或將 `server.js` 中的 `WsLiteServer` 換成 `socket.io` 並轉交同一份 `RoomRegistry`（[server/room-core.js](../server/room-core.js)）。
