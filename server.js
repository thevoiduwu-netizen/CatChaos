/**
 * Cat Chaos — Multiplayer Server
 * Run: node server.js
 * Works locally OR on GitHub Codespaces (free!)
 */

const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;

// ─── HTTP server (serves the game files) ───────────────────
const httpServer = http.createServer((req, res) => {
  let filePath = path.join(__dirname, req.url === '/' ? 'index.html' : req.url);
  const ext = path.extname(filePath);
  const mime = {
    '.html': 'text/html', '.js': 'application/javascript',
    '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon'
  }[ext] || 'text/plain';

  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
});

// ─── WebSocket server ───────────────────────────────────────
const wss = new WebSocket.Server({ server: httpServer });

const players = new Map(); // id -> { ws, state }
let nextId = 1;

function broadcast(data, excludeId = null) {
  const msg = JSON.stringify(data);
  for (const [id, player] of players) {
    if (id !== excludeId && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(msg);
    }
  }
}

wss.on('connection', (ws) => {
  const id = nextId++;
  const color = Math.floor(Math.random() * 0xffffff);

  players.set(id, {
    ws,
    state: { id, x: 0, y: 0.52, z: 0, ry: 0, action: 'idle', color, name: `Cat${id}` }
  });

  console.log(`Player ${id} connected. Total: ${players.size}`);

  // Send the new player their ID + all current players
  ws.send(JSON.stringify({
    type: 'init',
    id,
    color,
    players: [...players.entries()]
      .filter(([pid]) => pid !== id)
      .map(([, p]) => p.state)
  }));

  // Tell everyone else about the new player
  broadcast({ type: 'join', state: players.get(id).state }, id);

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      const player = players.get(id);
      if (!player) return;

      switch (msg.type) {
        case 'move':
          // Update stored state
          player.state.x   = msg.x;
          player.state.y   = msg.y;
          player.state.z   = msg.z;
          player.state.ry  = msg.ry;
          player.state.action = msg.action || 'idle';
          player.state.inCar  = msg.inCar || false;
          broadcast({ type: 'move', id, x: msg.x, y: msg.y, z: msg.z, ry: msg.ry, action: msg.action, inCar: msg.inCar }, id);
          break;

        case 'action':
          // Meow, hiss, swipe, knock — broadcast to all
          broadcast({ type: 'action', id, action: msg.action, x: msg.x, z: msg.z }, id);
          break;

        case 'chat':
          const text = String(msg.text || '').slice(0, 80);
          broadcast({ type: 'chat', id, name: player.state.name, text }, id);
          break;

        case 'name':
          player.state.name = String(msg.name || `Cat${id}`).slice(0, 16);
          broadcast({ type: 'rename', id, name: player.state.name }, id);
          break;
      }
    } catch (e) {
      // ignore malformed messages
    }
  });

  ws.on('close', () => {
    players.delete(id);
    broadcast({ type: 'leave', id });
    console.log(`Player ${id} disconnected. Total: ${players.size}`);
  });

  ws.on('error', () => ws.terminate());
});

httpServer.listen(PORT, () => {
  console.log(`\n🐱 Cat Chaos Multiplayer Server running!`);
  console.log(`   Local:      http://localhost:${PORT}`);
  console.log(`   Codespaces: https://<your-codespace>-${PORT}.app.github.dev`);
  console.log(`\n   Share your Codespace URL with friends to play together!\n`);
});
