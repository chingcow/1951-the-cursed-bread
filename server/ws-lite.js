/**
 * 輕量級零依賴 RFC 6455 WebSocket 伺服器（基於 Node.js 內建 http + crypto）
 * 支援文字訊框、分片重組、Masked client frames、16/64-bit 長度與 Ping/Pong 心跳。
 */

'use strict';

const crypto = require('crypto');
const EventEmitter = require('events');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeFrame(opcode, payloadBuf) {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(String(payloadBuf || ''), 'utf8');
  const len = payload.length;
  let header;

  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, payload]);
}

class WsClientSocket extends EventEmitter {
  constructor(socket, req) {
    super();
    this.socket = socket;
    this.req = req;
    this.readyState = 1; // OPEN
    this._buffer = Buffer.alloc(0);
    this._fragments = [];
    this._fragmentOpcode = 0;
    this.isAlive = true;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._handleClose(1006, ''));
    socket.on('end', () => this._handleClose(1000, ''));
    socket.on('error', (err) => {
      if (this.listenerCount('error') > 0) {
        this.emit('error', err);
      }
      this._handleClose(1006, err.message || '');
    });
  }

  send(data) {
    if (this.readyState !== 1 || !this.socket || this.socket.destroyed || !this.socket.writable) return false;
    try {
      const text = typeof data === 'string' ? data : JSON.stringify(data);
      this.socket.write(encodeFrame(0x1, Buffer.from(text, 'utf8')));
      return true;
    } catch (e) {
      this._handleClose(1006, e.message || '');
      return false;
    }
  }

  ping() {
    if (this.readyState !== 1 || !this.socket.writable) return;
    try {
      this.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
    } catch (e) {
      // ignore
    }
  }

  pong(payload = Buffer.alloc(0)) {
    if (this.readyState !== 1 || !this.socket.writable) return;
    try {
      this.socket.write(encodeFrame(0xA, payload));
    } catch (e) {
      // ignore
    }
  }

  close(code = 1000, reason = '') {
    if (this.readyState >= 2) return;
    this.readyState = 2;
    try {
      const reasonBuf = Buffer.from(String(reason || ''), 'utf8');
      const body = Buffer.allocUnsafe(2 + reasonBuf.length);
      body.writeUInt16BE(code, 0);
      reasonBuf.copy(body, 2);
      if (this.socket.writable) {
        this.socket.write(encodeFrame(0x8, body));
      }
      this.socket.end();
    } catch (e) {
      // ignore
    }
    this._handleClose(code, reason);
  }

  _handleClose(code, reason) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.emit('close', code, reason);
  }

  _onData(chunk) {
    this._buffer = this._buffer.length ? Buffer.concat([this._buffer, chunk]) : chunk;

    // 防止異常封包無限膨脹（上限 2 MB）
    if (this._buffer.length > 2 * 1024 * 1024) {
      this.close(1009, 'Payload too large');
      return;
    }

    while (this._buffer.length >= 2) {
      const b0 = this._buffer[0];
      const b1 = this._buffer[1];
      const fin = Boolean(b0 & 0x80);
      const opcode = b0 & 0x0f;
      const masked = Boolean(b1 & 0x80);
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._buffer.length < 4) return;
        payloadLen = this._buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._buffer.length < 10) return;
        const bigLen = this._buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(2 * 1024 * 1024)) {
          this.close(1009, 'Payload too large');
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      const frameLen = offset + maskLen + payloadLen;
      if (this._buffer.length < frameLen) return;

      let payload;
      if (masked) {
        const maskKey = this._buffer.subarray(offset, offset + 4);
        payload = Buffer.allocUnsafe(payloadLen);
        const start = offset + 4;
        for (let i = 0; i < payloadLen; i++) {
          payload[i] = this._buffer[start + i] ^ maskKey[i & 3];
        }
      } else {
        payload = Buffer.from(this._buffer.subarray(offset, frameLen));
      }

      this._buffer = this._buffer.subarray(frameLen);

      if (opcode === 0x8) {
        // Close
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
        const reason = payload.length > 2 ? payload.subarray(2).toString('utf8') : '';
        this.close(code, reason);
        return;
      }
      if (opcode === 0x9) {
        // Ping
        this.isAlive = true;
        this.pong(payload);
        continue;
      }
      if (opcode === 0xA) {
        // Pong
        this.isAlive = true;
        continue;
      }

      if (opcode === 0x0) {
        // Continuation
        this._fragments.push(payload);
        if (fin) {
          const full = Buffer.concat(this._fragments);
          const op = this._fragmentOpcode;
          this._fragments = [];
          this._fragmentOpcode = 0;
          if (op === 0x1) this.emit('message', full.toString('utf8'));
        }
      } else if (opcode === 0x1 || opcode === 0x2) {
        if (!fin) {
          this._fragmentOpcode = opcode;
          this._fragments = [payload];
        } else if (opcode === 0x1) {
          this.emit('message', payload.toString('utf8'));
        }
      }
    }
  }
}

class WsLiteServer extends EventEmitter {
  constructor(options = {}) {
    super();
    this.path = options.path || '/ws';
    this.clients = new Set();
    this._heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          client.close(1001, 'Heartbeat timeout');
          this.clients.delete(client);
          continue;
        }
        client.isAlive = false;
        client.ping();
      }
    }, 30000);
    if (this._heartbeatTimer.unref) this._heartbeatTimer.unref();
  }

  attach(httpServer) {
    httpServer.on('upgrade', (req, socket, head) => {
      const reqPath = (req.url || '').split('?')[0];
      if (this.path && reqPath !== this.path) {
        socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const key = req.headers['sec-websocket-key'];
      const upgrade = String(req.headers.upgrade || '').toLowerCase();
      if (!key || upgrade !== 'websocket') {
        socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const acceptKey = crypto
        .createHash('sha1')
        .update(key + WS_GUID)
        .digest('base64');

      const headers = [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
        '\r\n',
      ].join('\r\n');

      socket.write(headers);

      const ws = new WsClientSocket(socket, req);
      this.clients.add(ws);
      ws.on('close', () => this.clients.delete(ws));
      this.emit('connection', ws, req);

      if (head && head.length > 0) {
        ws._onData(head);
      }
    });
  }

  close() {
    clearInterval(this._heartbeatTimer);
    for (const c of this.clients) {
      c.close(1001, 'Server shutting down');
    }
    this.clients.clear();
  }
}

module.exports = { WsLiteServer, WsClientSocket };
