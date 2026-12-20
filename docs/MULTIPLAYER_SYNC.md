# 《1951：被詛咒的麵包》6 碼房間碼 ＋ WebSocket 即時同步指南

## 1. 架構總覽（Web ＋ Steam Electron / Tauri 共用同一套 `wss://` 端點）

- **權威伺服器狀態拆分**：
  - `publicState`：全房共享公開場況（階段、輪數、地點剩餘線索、掉落線索、角色 HP／AP／位置／手牌張數、當前回合者、骰子結果、結構化多語事件 Log、結局結算）。
  - `privateStateBySeat[seatId]`：僅傳送至對應席位 WebSocket 的私人機密（該玩家手牌明細、階段二秘密身分辨認卡、**僅抽牌者本人可見的弱點牌確認彈窗**、僅目標玩家可見的線索索取／棄牌彈窗）。
- **零回歸離線備援**：單人／本機輪流（Hotseat）＋本地 AI 模式完整保留，離線狀態下無需任何後端即可正常遊玩。
- **統一 `WS_SERVER_URL` 端點解析優先順序**（[js/net.js](../js/net.js)）：
  1. `window.WS_SERVER_URL`（Steam Electron `preload.js` 或 Tauri 注入）
  2. `<meta name="ws-server-url" content="wss://...">`（[index.html](../index.html)）
  3. 網址參數 `?ws=wss://...`
  4. `localStorage.getItem('cursed_bread_ws_url')`（大廳連線設定覆寫）
  5. 本機自動偵測：`ws(s)://<location.host>/ws`

---

## 2. WebSocket 事件協定清單（Protocol v1.0.0）

### 客戶端 → 伺服器（Client Commands）

| 事件 Type | 必要欄位 | 說明 |
| --- | --- | --- |
| `CREATE_ROOM` | `{ playerName, maxPlayers }` | 建立 2–4 人房間，伺服器回傳 6 碼房間碼、`seatId` 與 `seatToken`。 |
| `JOIN_ROOM` | `{ roomCode, playerName }` | 輸入 6 碼房間碼入座（若已開局且有 AI 空位，可熱接手空位）。 |
| `RECONNECT_SEAT` | `{ roomCode, seatToken }` | 斷線／刷新頁面後自動憑 `seatToken` 恢復原席位與完整手牌／畫面。 |
| `CONFIGURE_ROOM` | `{ maxPlayers?, captainIndex?, seatNames? }` | 房主調整人數（2–4 人）與指定唯一隊長。 |
| `START_MATCH` | `{}` | 房主開始對局，未入座空位由伺服器端 AI 自動接管。 |
| `MOVE_PLAYER` | `{ locationId }` | 移動至相鄰地點（權威檢查 1 AP、聖堂樓閣隊長禁入、戒嚴 +1 AP）。 |
| `ROLL_3D6` | `{}` | 權威擲出 3D6 搜證檢定（最高優先判定 `[6, 6, 6]` 王炸直接通過）。 |
| `ROLL_4D6_ALTAR` | `{}` | 階段三於村郊祭壇消耗 1 AP + 2 線索擲 4D6。 |
| `APPLY_ROLL_CARD` | `{ ownerId, cardUid, payload }` | 套用骰子調整卡或隊友【臨場支援】卡。 |
| `RESOLVE_ROLL` | `{}` | 最終結算骰子檢定、獎勵與王炸 6-6-6。 |
| `DRAW_CARD` | `{ cardUid, targetId?, extraChoice? }` | 透過抽牌技能卡（如冷靜搜查／清醒喚醒）權威抽牌。 |
| `PLAY_CARD` | `{ cardUid, targetId?, extraChoice? }` | 打出行動／生存／幫助手牌（每回合主動出牌上限 3 張）。 |
| `SUBMIT_CLUES` | `{ contributions }` | 分配並發起階段線索上繳／隊友線索索取要求。 |
| `RESPOND_CLUE_REQUEST` | `{ accept, reason? }` | 被索取線索的隊友本人接受或拒絕（拒絕不扣資源）。 |
| `CONFIRM_WEAKNESS` | `{}` | **僅限抽牌者本人席位**確認結算弱點牌，非抽牌者無權觸發。 |
| `RESOLVE_MODAL` | `{ modalType, ... }` | 結算階段翻牌、旅店看牌、鎮公所治療、鐘樓獎勵、麥角／超限棄牌。 |
| `END_TURN` | `{}` | 結束回合並由伺服器輪替下一位真人或排程 AI 回合。 |
| `LEAVE_ROOM` | `{}` | 主動離開房間（開局中離開將交由伺服器 AI 接管，不卡全房）。 |
| `PING` | `{ ts }` | 連線心跳檢測。 |

### 伺服器 → 客戶端（Server Broadcasts / Unicast）

| 事件 Type | 傳送對象 | 說明 |
| --- | --- | --- |
| `ROOM_CREATED` / `ROOM_JOINED` | 單播（連線者） | 回傳 `roomCode`、`seatId`、`seatToken` 與大廳狀態。 |
| `LOBBY_UPDATE` | 全房廣播 | 同步入座人數、房主、隊長與空位 AI 標記。 |
| `STATE_SYNC` | 依席位客製單播 | 傳送 `{ publicState, privateState, seq, room }`，嚴格隔離手牌與秘密身分。 |
| `WEAKNESS_DRAWN` | **僅單播抽牌者** | 觸發阻斷式弱點確認彈窗與恐怖壓迫音效。 |
| `WEAKNESS_OBSERVER_NOTICE` | **廣播其他玩家** | 僅顯示右上角非阻斷預覽通知與輕提示音，絕無確認鍵。 |
| `ROOM_EVENT` | 全房廣播 | 同步骰子動畫、飛行動畫、Toast 與冷卻防重疊 SFX。 |
| `SEAT_STATUS` | 全房廣播 | 同步隊友加入、斷線、重連或 AI 接管狀態。 |
| `PONG` / `ERROR` | 單播 | 心跳回應與錯誤代碼。 |

---

## 3. 本機啟動與 2 個瀏覽器分頁實測步驟

1. **啟動本機整合伺服器（HTTP 靜態檔 ＋ WebSocket `/ws`）**：
   ```bash
   node server.js
   ```
   預設啟動於 `http://localhost:8080` 與 `ws://localhost:8080/ws`（健康檢查：`http://localhost:8080/api/health`）。

2. **開啟 2 個瀏覽器分頁模擬多人聯機**：
   - **分頁 A（房主）**：開啟 `http://localhost:8080/` → 點擊「調查開始」→ 於設定面板切換至「**🌐 線上聯機（6 碼房號）**」→ 點擊「建立 6 碼房間」取得例如 `K7M9P2`。
   - **分頁 B（隊友）**：開啟 `http://localhost:8080/`（或直接貼上分頁 A 複製的 `?room=K7M9P2` 分享連結）→ 切換至「線上聯機」→ 輸入 6 碼房號 `K7M9P2` 與暱稱 → 點擊「加入房間」。
   - **開始對局**：分頁 A 確認人數（空位自動顯示「AI 接管」）後點擊「點亮提燈・全員開局」，雙方同步進入牌桌並各自在底部看到**自己的手牌與席位**。

3. **驗證斷線重連**：
   - 在分頁 B 直接按下重新整理（`F5` / `Cmd+R`）。
   - 前端自動讀取 `localStorage('cursed_bread_net_session')` 中的 `roomCode` + `seatToken` 送出 `RECONNECT_SEAT`，無需重新輸入房號即刻恢復原席位、血量、AP 與私密手牌。

4. **驗證弱點牌隔離與 3D6 王炸同步**：
   - 抽到弱點牌時，僅抽牌者分頁彈出阻斷式確認窗與恐怖音效；另一分頁僅出現右上角非阻斷預覽通知且無確認鍵。
   - 擲出 3D6（含 `[6, 6, 6]` 王炸直接通過檢定）時，伺服器統一結算並即時透過 `STATE_SYNC` 同步至所有分頁與多語 Log（各分頁可各自獨立切換 `繁 / 简 / EN` 而不互相干擾）。

---

## 4. 部署至 Cloudflare Durable Objects / PartyKit 或 Steam 打包

### A. Cloudflare Durable Objects（推薦，全球低延遲 `wss://`）
```bash
npx wrangler deploy
```
部署完成後取得 `wss://cursed-bread-1951-ws.<your-subdomain>.workers.dev/ws`，填入 [index.html](../index.html) 的 `<meta name="ws-server-url" content="wss://...">` 即可讓 GitHub Pages 靜態網頁直接連上雲端房間。

### B. Steam 桌面打包（Electron / Tauri）
- **Electron**：於 `preload.js` 注入 `window.WS_SERVER_URL = process.env.WS_SERVER_URL || 'wss://cursed-bread-1951-ws.<your-subdomain>.workers.dev/ws';`。
- **Tauri**：於 `index.html` `<meta name="ws-server-url">` 或建置腳本寫入 `window.WS_SERVER_URL`，無需修改任何遊戲邏輯即可直接連上同一套 `wss://` 後端；無網路時自動保留單機／本機 AI 離線模式。

### C. Socket.io 替代方案（若改用 Node VPS / Render / Fly.io）
若未來偏好部署在長駐 Node 容器並使用 `socket.io`：
1. 保持 [server/room-core.js](../server/room-core.js) 的 `RoomSession` 與 `RoomRegistry` 零改動，僅需將 `ws.send(obj)` 封裝成 `ioSocket.emit('msg', obj)`、`ws.on('message', cb)` 對應 `ioSocket.on('msg', cb)`。
2. `socket.join(roomCode)` 取代手動房間陣列廣播，並維持相同 `STATE_SYNC` / `WEAKNESS_DRAWN` / `WEAKNESS_OBSERVER_NOTICE` 負載格式。
