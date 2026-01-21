const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const os = require('os');

const PORT = 3000;

// 获取本机局域网IP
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

// MIME类型映射
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif'
};

// 创建HTTP服务器提供静态文件
const server = http.createServer((req, res) => {
  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.join(__dirname, 'public', filePath);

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

// 创建WebSocket服务器
const wss = new WebSocket.Server({ server });

// 游戏房间管理
const rooms = new Map();

// 游戏常量
const GAME_WIDTH = 1200;
const GAME_HEIGHT = 800;
const TANK_SIZE = 40;

// 生成随机障碍物
function generateObstacles() {
  const obstacles = [];
  const numObstacles = 15 + Math.floor(Math.random() * 10); // 15-24个障碍物
  const safeZoneLeft = 150;
  const safeZoneRight = GAME_WIDTH - 150;
  const safeZoneY1 = GAME_HEIGHT / 2 - 80;
  const safeZoneY2 = GAME_HEIGHT / 2 + 80;

  for (let i = 0; i < numObstacles; i++) {
    let attempts = 0;
    let validPosition = false;
    let obstacle;

    while (!validPosition && attempts < 50) {
      const type = Math.random();
      let width, height;

      if (type < 0.4) {
        width = 40 + Math.random() * 20;
        height = 40 + Math.random() * 20;
      } else if (type < 0.7) {
        width = 80 + Math.random() * 60;
        height = 30 + Math.random() * 20;
      } else {
        width = 30 + Math.random() * 20;
        height = 80 + Math.random() * 60;
      }

      const x = 100 + Math.random() * (GAME_WIDTH - 200 - width);
      const y = 80 + Math.random() * (GAME_HEIGHT - 160 - height);

      obstacle = { x, y, width, height };

      const inLeftSafeZone = x < safeZoneLeft && y > safeZoneY1 && y < safeZoneY2;
      const inRightSafeZone = x + width > safeZoneRight && y > safeZoneY1 && y < safeZoneY2;

      if (inLeftSafeZone || inRightSafeZone) {
        attempts++;
        continue;
      }

      let overlaps = false;
      for (const existing of obstacles) {
        if (x < existing.x + existing.width + 20 &&
            x + width + 20 > existing.x &&
            y < existing.y + existing.height + 20 &&
            y + height + 20 > existing.y) {
          overlaps = true;
          break;
        }
      }

      if (!overlaps) {
        validPosition = true;
      }
      attempts++;
    }

    if (validPosition) {
      obstacles.push(obstacle);
    }
  }

  return obstacles;
}

// 创建新游戏状态
function createGameState() {
  return {
    players: {},
    bullets: [],
    obstacles: generateObstacles(),
    gameStarted: false,
    gameOver: false,
    winner: null
  };
}

// 广播消息给房间内所有玩家
function broadcast(roomId, message) {
  const room = rooms.get(roomId);
  if (room) {
    room.players.forEach(player => {
      if (player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(JSON.stringify(message));
      }
    });
  }
}

// 处理WebSocket连接
wss.on('connection', (ws) => {
  let currentRoom = null;
  let playerId = null;

  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data);

      switch (message.type) {
        case 'join': {
          // 寻找可用房间或创建新房间
          let roomId = null;
          for (const [id, room] of rooms) {
            if (room.players.size < 2 && !room.gameState.gameStarted) {
              roomId = id;
              break;
            }
          }

          if (!roomId) {
            roomId = 'room_' + Date.now();
            rooms.set(roomId, {
              players: new Map(),
              gameState: createGameState()
            });
          }

          const room = rooms.get(roomId);
          playerId = room.players.size === 0 ? 1 : 2;
          currentRoom = roomId;

          // 设置玩家初始位置
          const startPositions = {
            1: { x: 100, y: GAME_HEIGHT / 2, angle: 0, color: '#4CAF50' },
            2: { x: GAME_WIDTH - 100, y: GAME_HEIGHT / 2, angle: Math.PI, color: '#2196F3' }
          };

          room.players.set(playerId, { ws, id: playerId });
          room.gameState.players[playerId] = {
            ...startPositions[playerId],
            health: 100,
            score: 0,
            lastShot: 0
          };

          // 发送玩家信息
          ws.send(JSON.stringify({
            type: 'joined',
            playerId,
            roomId,
            gameState: room.gameState
          }));

          // 如果两个玩家都加入了，开始游戏
          if (room.players.size === 2) {
            room.gameState.gameStarted = true;
            broadcast(roomId, {
              type: 'gameStart',
              gameState: room.gameState
            });
          } else {
            ws.send(JSON.stringify({
              type: 'waiting',
              message: '等待另一位玩家加入...'
            }));
          }
          break;
        }

        case 'move': {
          if (!currentRoom || !playerId) return;
          const room = rooms.get(currentRoom);
          if (!room || !room.gameState.gameStarted || room.gameState.gameOver) return;

          const player = room.gameState.players[playerId];
          if (!player) return;

          // 更新玩家位置
          player.x = Math.max(TANK_SIZE/2, Math.min(GAME_WIDTH - TANK_SIZE/2, message.x));
          player.y = Math.max(TANK_SIZE/2, Math.min(GAME_HEIGHT - TANK_SIZE/2, message.y));
          player.angle = message.angle;

          broadcast(currentRoom, {
            type: 'playerMoved',
            playerId,
            x: player.x,
            y: player.y,
            angle: player.angle
          });
          break;
        }

        case 'shoot': {
          if (!currentRoom || !playerId) return;
          const room = rooms.get(currentRoom);
          if (!room || !room.gameState.gameStarted || room.gameState.gameOver) return;

          const player = room.gameState.players[playerId];
          if (!player) return;

          const now = Date.now();
          if (now - player.lastShot < 500) return; // 射击冷却
          player.lastShot = now;

          const bullet = {
            id: Date.now() + '_' + playerId,
            playerId,
            x: player.x + Math.cos(player.angle) * (TANK_SIZE/2 + 5),
            y: player.y + Math.sin(player.angle) * (TANK_SIZE/2 + 5),
            angle: player.angle,
            speed: 6
          };

          room.gameState.bullets.push(bullet);

          broadcast(currentRoom, {
            type: 'bulletFired',
            bullet
          });
          break;
        }

        case 'bulletHit': {
          if (!currentRoom || !playerId) return;
          const room = rooms.get(currentRoom);
          if (!room || room.gameState.gameOver) return;

          const targetPlayer = room.gameState.players[message.targetId];
          if (!targetPlayer) return;

          targetPlayer.health -= 20;

          // 移除子弹
          room.gameState.bullets = room.gameState.bullets.filter(b => b.id !== message.bulletId);

          broadcast(currentRoom, {
            type: 'playerHit',
            targetId: message.targetId,
            health: targetPlayer.health,
            bulletId: message.bulletId
          });

          // 检查游戏是否结束
          if (targetPlayer.health <= 0) {
            room.gameState.gameOver = true;
            room.gameState.winner = playerId;

            broadcast(currentRoom, {
              type: 'gameOver',
              winner: playerId
            });
          }
          break;
        }

        case 'restart': {
          if (!currentRoom) return;
          const room = rooms.get(currentRoom);
          if (!room) return;

          // 重置游戏状态
          room.gameState = createGameState();
          room.gameState.gameStarted = true;

          // 重新设置玩家
          const startPositions = {
            1: { x: 100, y: GAME_HEIGHT / 2, angle: 0, color: '#4CAF50' },
            2: { x: GAME_WIDTH - 100, y: GAME_HEIGHT / 2, angle: Math.PI, color: '#2196F3' }
          };

          room.players.forEach((player, id) => {
            room.gameState.players[id] = {
              ...startPositions[id],
              health: 100,
              score: 0,
              lastShot: 0
            };
          });

          broadcast(currentRoom, {
            type: 'gameRestart',
            gameState: room.gameState
          });
          break;
        }
      }
    } catch (e) {
      console.error('消息处理错误:', e);
    }
  });

  ws.on('close', () => {
    if (currentRoom && playerId) {
      const room = rooms.get(currentRoom);
      if (room) {
        room.players.delete(playerId);
        delete room.gameState.players[playerId];

        if (room.players.size === 0) {
          rooms.delete(currentRoom);
        } else {
          broadcast(currentRoom, {
            type: 'playerLeft',
            playerId
          });
        }
      }
    }
  });
});

// 启动服务器
server.listen(PORT, '0.0.0.0', () => {
  const localIP = getLocalIP();
  console.log('\n========================================');
  console.log('🎮 坦克大战服务器已启动!');
  console.log('========================================');
  console.log(`本机访问: http://localhost:${PORT}`);
  console.log(`局域网访问: http://${localIP}:${PORT}`);
  console.log('========================================');
  console.log('让另一台电脑访问局域网地址即可联机对战!');
  console.log('========================================\n');
});
