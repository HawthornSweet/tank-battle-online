const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const os = require('os');

const { handleBattleMessage, handleDisconnect: handleBattleDisconnect, createBattleFromLobby } = require('./battle');
const { handleLobbyMessage, handleLobbyDisconnect, removeFromLobby, returnToLobby } = require('./lobby');
const { initStore, getOrCreatePlayer, updatePlayer, saveNow, processLogin, buyItem, buyTank } = require('./player-store');

const PORT = 3000;

// ==================== 获取本机局域网IP ====================
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// ==================== MIME类型映射 ====================
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif'
};

initStore();

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, res, onComplete) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 1e6) {
      res.writeHead(413);
      res.end('Payload too large');
      req.destroy();
    }
  });
  req.on('end', () => {
    if (!body) {
      onComplete(null, {});
      return;
    }
    try {
      const data = JSON.parse(body);
      onComplete(null, data);
    } catch (err) {
      onComplete(err);
    }
  });
}

function handleApiRequest(req, res) {
  if (req.method === 'POST' && req.url === '/api/login') {
    readJsonBody(req, res, (err, data) => {
      if (err) {
        sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
        return;
      }
      const playerId = String(data.playerId || '').trim();
      if (!playerId) {
        sendJson(res, 400, { ok: false, error: 'playerId required' });
        return;
      }
      const result = processLogin(playerId);
      sendJson(res, 200, { ok: true, profile: result.player, bonus: result.bonus });
    });
    return true;
  }

  if (req.method === 'POST' && req.url === '/api/profile') {
    readJsonBody(req, res, (err, data) => {
      if (err) {
        sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
        return;
      }
      const playerId = String(data.playerId || '').trim();
      if (!playerId) {
        sendJson(res, 400, { ok: false, error: 'playerId required' });
        return;
      }
      // 注意：不允许客户端直接更新coins，只能通过服务端逻辑（购买、奖励）修改
      const profile = updatePlayer(playerId, {
        color: data.color,
        tankType: data.tankType,
      });
      sendJson(res, 200, { ok: true, profile });
    });
    return true;
  }

  if (req.method === 'POST' && req.url === '/api/buy') {
    readJsonBody(req, res, (err, data) => {
      if (err) {
        sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
        return;
      }
      const playerId = String(data.playerId || '').trim();
      const itemId = String(data.itemId || '').trim();
      const cost = Number(data.cost);
      
      if (!playerId || !itemId || !cost) {
        sendJson(res, 400, { ok: false, error: 'Missing parameters' });
        return;
      }
      
      const success = buyItem(playerId, itemId, cost);
      
      if (success) {
        const player = getOrCreatePlayer(playerId);
        sendJson(res, 200, { ok: true, success: true, profile: player });
      } else {
        sendJson(res, 200, { ok: true, success: false, error: 'Purchase failed' });
      }
    });
    return true;
  }

  if (req.method === 'POST' && req.url === '/api/buyTank') {
    readJsonBody(req, res, (err, data) => {
      if (err) {
        sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
        return;
      }
      const playerId = String(data.playerId || '').trim();
      const tankId = String(data.tankId || '').trim();
      const cost = Number(data.cost);
      
      if (!playerId || !tankId || !cost) {
        sendJson(res, 400, { ok: false, error: 'Missing parameters' });
        return;
      }
      
      const success = buyTank(playerId, tankId, cost);
      
      if (success) {
        const player = getOrCreatePlayer(playerId);
        sendJson(res, 200, { ok: true, success: true, profile: player });
      } else {
        sendJson(res, 200, { ok: true, success: false, error: 'Purchase failed (not enough coins or already owned)' });
      }
    });
    return true;
  }

  return false;
}

// ==================== 创建HTTP服务器 ====================
const server = http.createServer((req, res) => {
  if (req.url && req.url.startsWith('/api/')) {
    const handled = handleApiRequest(req, res);
    if (!handled) {
      sendJson(res, 404, { ok: false, error: 'Not found' });
    }
    return;
  }

  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.join(__dirname, '..', 'public', filePath);

  const ext = path.extname(filePath);
  const contentType = mimeTypes[ext] || 'text/plain';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('File not found');
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    }
  });
});

// ==================== 创建WebSocket服务器 ====================
const wss = new WebSocket.Server({ server });

wss.on('connection', (ws) => {
  // context 包含：odId(大厅ID), inLobby, currentRoom, playerId(对战ID)
  let context = { odId: null, inLobby: false, currentRoom: null, playerId: null };

  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data);

      // 大厅相关消息
      if (message.type.startsWith('lobby') || message.type === 'joinLobby' ||
          message.type === 'updateTank' || message.type === 'inviteBattle' ||
          message.type === 'respondInvite' || message.type === 'startBattle' ||
          message.type === 'leaveLobby') {
        context = handleLobbyMessage(ws, message, context) || context;

        // 检查是否需要启动对战
        if (context.startBattleWith && context.battleConfig) {
          const { player1, player2 } = context.battleConfig;

          // 从大厅移除两个玩家
          removeFromLobby(player1.odId);
          removeFromLobby(player2.odId);

          // 创建对战并返回新的context
          const battleResult = createBattleFromLobby(player1, player2);

          // 更新当前玩家的context
          context = {
            ...context,
            inLobby: false,
            currentRoom: battleResult.roomId,
            playerId: player1.odId === context.odId ? 1 : 2,
            startBattleWith: null,
            battleConfig: null,
          };
        }
      }
      // 确认对战开始 (用于更新从大厅进入对战的玩家 context)
      else if (message.type === 'confirmBattleStart') {
        context = {
          ...context,
          inLobby: false,
          currentRoom: message.roomId,
          playerId: message.playerId,
          startBattleWith: null,
          battleConfig: null,
        };
      }
      // 对战相关消息
      else if (message.type === 'move' || message.type === 'shoot' ||
               message.type === 'bulletHit' || message.type === 'laserHit' ||
               message.type === 'flameHit' || message.type === 'restart' ||
               message.type === 'returnToLobby') {
        
        if (message.type === 'returnToLobby' && context.currentRoom) {
          // 处理返回大厅
          handleBattleDisconnect(context);
          const playerData = { color: context.battleColor, tankType: context.battleTankType };
          const newOdId = returnToLobby(ws, playerData);
          context = { odId: newOdId, inLobby: true, currentRoom: null, playerId: null };
        } else {
          context = handleBattleMessage(ws, message, context) || context;

          // 检查对战是否结束需要返回大厅
          if (context.returnToLobby) {
            const playerData = { color: context.battleColor, tankType: context.battleTankType };
            const newOdId = returnToLobby(ws, playerData);
            context = { odId: newOdId, inLobby: true, currentRoom: null, playerId: null, returnToLobby: false };
          }
        }
      }
      // 兼容旧的join消息 - 重定向到大厅
      else if (message.type === 'join') {
        ws.send(JSON.stringify({ type: 'redirectToLobby' }));
      }
    } catch (e) {
      console.error('消息处理错误:', e);
    }
  });

  ws.on('close', () => {
    if (context.inLobby) {
      handleLobbyDisconnect(context);
    }
    if (context.currentRoom) {
      handleBattleDisconnect(context);
    }
  });
});

function handleShutdown(signal) {
  try {
    saveNow();
  } catch (err) {
    console.error(`保存存档失败(${signal})`, err);
  }
  process.exit(0);
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('exit', () => {
  try {
    saveNow();
  } catch (err) {
    console.error('退出保存失败', err);
  }
});

// ==================== 启动服务器 ====================
server.listen(PORT, '0.0.0.0', () => {
  const localIP = getLocalIP();
  console.log('\n========================================');
  console.log('🎮 坦克大战服务器已启动!');
  console.log('========================================');
  console.log(`本机访问: http://localhost:${PORT}`);
  console.log(`局域网访问: http://${localIP}:${PORT}`);
  console.log('========================================');
  console.log('新功能: 大厅系统 - 碰撞邀请对战!');
  console.log('========================================\n');
});
