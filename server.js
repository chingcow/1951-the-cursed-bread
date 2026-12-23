/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 本機開發與即時同步伺服器（靜態資源 HTTP ＋ 權威 WebSocket `/ws`）
 *
 * 啟動方式：node server.js（預設監聽 http://0.0.0.0:8080 與 ws://0.0.0.0:8080/ws）
 * 可透過環境變數 PORT 指定連接埠；正式上線 / Steam 打包請切換至 Cloudflare Durable Objects 的 wss:// 端點。
 */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WsLiteServer } = require('./server/ws-lite');
const { RoomRegistry } = require('./server/room-core');

const PORT = Number(process.env.PORT || 8080);
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

const roomRegistry = new RoomRegistry();

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (urlPath === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  // 健康檢查與房號狀態端點（方便 Electron/Tauri 或監控探測）
  if (urlPath === '/api/health') {
    const body = JSON.stringify({
      ok: true,
      service: '1951-cursed-bread-ws',
      runtime: 'node-ws-lite',
      ...roomRegistry.getStats(),
      wsPath: '/ws',
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    res.end(body);
    return;
  }

  if (urlPath === '/api/public-rooms') {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const prefLang = parsedUrl.searchParams.get('lang') || null;
    const body = JSON.stringify({
      ok: true,
      rooms: roomRegistry.listPublicRooms(prefLang),
      serverTime: Date.now(),
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    res.end(body);
    return;
  }

  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const fullPath = path.resolve(ROOT, rel);
  if (!fullPath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  // 防止直接透過 HTTP 讀取伺服器原始碼或設定檔
  if (rel.startsWith('server/') || rel === 'server.js') {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Not Found: ${urlPath}`);
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const isImage = ext === '.jpeg' || ext === '.jpg' || ext === '.png' || ext === '.webp';
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': isImage ? 'public, max-age=86400' : 'no-cache',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(fullPath);
    stream.on('error', (streamErr) => {
      console.error(`500 STREAM ERROR ${urlPath}:`, streamErr.message);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });
});

const wss = new WsLiteServer({ path: '/ws' });
wss.attach(server);
wss.on('connection', (ws) => {
  roomRegistry.attachSocketHandler(ws);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(
    `1951: The Cursed Bread server listening on http://0.0.0.0:${PORT} (WS: ws://0.0.0.0:${PORT}/ws, root: ${ROOT})`
  );
});
