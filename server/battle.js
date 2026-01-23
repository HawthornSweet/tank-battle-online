const WebSocket = require('ws');
const { getOrCreatePlayer, addKillReward, consumeItem } = require('./player-store');
const { GAME_WIDTH, GAME_HEIGHT, TANK_SIZE, generateObstacles } = require('./utils');

const TANK_TYPE_DEFAULTS = {
  laser: {
    id: 'laser',
    name: '激光坦克',
    description: '穿透一切障碍(有距离)',
    maxHealth: 90,
    moveSpeed: 2.0,
    rotationSpeed: 0.04,
    bulletSpeed: 0,
    damage: 55.5,
    maxAmmo: 5,
    reloadTime: 2500,
    fireRate: 1000,
    special: 'laser',
    laserDuration: 1000,
    laserRange: 600,
  },
  flamethrower: {
    id: 'flamethrower',
    name: '喷火坦克',
    description: '持续灼烧敌人',
    maxHealth: 70,
    moveSpeed: 2.2,
    rotationSpeed: 0.05,
    bulletSpeed: 0,
    damage: 20,
    maxAmmo: 2,
    reloadTime: 7000,
    fireRate: 2000,
    special: 'flame',
    flameDuration: 2000,
    flameDamageInterval: 800,
  },
  ice: {
    id: 'ice',
    name: '寒冰坦克',
    description: '减速敌人，1%概率冰冻',
    maxHealth: 80,
    moveSpeed: 2.3,
    rotationSpeed: 0.045,
    bulletSpeed: 7,
    damage: 40,
    maxAmmo: 7,
    reloadTime: 2200,
    fireRate: 200,
    special: 'ice',
    slowDuration: 3000,
    slowFactor: 0.5,
    freezeChance: 0.01,
    freezeDuration: 2000,
  },
};

function normalizeTankType(tankType) {
  if (!tankType || typeof tankType !== 'object') return null;
  const defaults = TANK_TYPE_DEFAULTS[tankType.id];
  if (!defaults) return { ...tankType };
  return { ...defaults, ...tankType };
}

// ==================== 房间管理 ====================
const rooms = new Map();

// ==================== 创建游戏状态 ====================
function createGameState() {
  return {
    players: {},
    bullets: [],
    lasers: [],
    flames: [],
    obstacles: generateObstacles(),
    gameStarted: false,
    gameOver: false,
    winner: null
  };
}

// ==================== 广播消息 ====================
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

// ==================== 处理对战消息 ====================
function handleBattleMessage(ws, message, context) {
  const { currentRoom, playerId } = context;

  switch (message.type) {
    case 'join': {
      return handleJoin(ws, context);
    }

    case 'move': {
      if (!currentRoom || !playerId) return context;
      const room = rooms.get(currentRoom);
      if (!room || !room.gameState.gameStarted || room.gameState.gameOver) return context;

      const player = room.gameState.players[playerId];
      if (!player) return context;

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
       if (!currentRoom || !playerId) return context;
       const room = rooms.get(currentRoom);
       if (!room || !room.gameState.gameStarted || room.gameState.gameOver) return context;
 
       const player = room.gameState.players[playerId];
       if (!player) return context;

       const normalizedTank = normalizeTankType(player.tankType);
       if (normalizedTank) player.tankType = normalizedTank;

       const now = Date.now();
       const fireRate = player.tankType?.fireRate || 500;
       if (now - player.lastShot < fireRate) return context;
       player.lastShot = now;
       
       const special = player.tankType?.special;
       
       console.log('[SHOOT] Player', playerId, 'special:', special, 'tankType:', player.tankType?.id);
       
       // 激光坦克
       if (special === 'laser') {
         // 初始化激光数组
         if (!room.gameState.lasers) room.gameState.lasers = [];
         
         const laser = {
           id: Date.now() + '_laser_' + playerId,
           playerId,
           x: player.x,
           y: player.y,
           angle: player.angle,
           startTime: now,
           duration: player.tankType?.laserDuration || 1000,
           damage: player.tankType?.damage || 55.5,
           range: player.tankType?.laserRange || 600,
           hasHit: {}
         };
         
         room.gameState.lasers.push(laser);
         
         broadcast(currentRoom, {
           type: 'laserFired',
           laser
         });
         break;
       }
       
       // 喷火坦克
       if (special === 'flame') {
         // 初始化火焰数组
         if (!room.gameState.flames) room.gameState.flames = [];
         
         const flame = {
           id: Date.now() + '_flame_' + playerId,
           playerId,
           x: player.x,
           y: player.y,
           angle: player.angle,
           startTime: now,
           duration: player.tankType?.flameDuration || 2000,
           damagePerTick: player.tankType?.damage || 20,
           tickInterval: player.tankType?.flameDamageInterval || 800,
           lastDamageTick: {}
         };
         
         room.gameState.flames.push(flame);
         
         broadcast(currentRoom, {
           type: 'flameFired',
           flame
         });
         break;
       }
       
       // 普通子弹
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

    case 'useItem': {
      if (!currentRoom || !playerId) return context;
      const room = rooms.get(currentRoom);
      if (!room || room.gameState.gameOver) return context;

      const player = room.gameState.players[playerId];
      const roomPlayer = room.players.get(playerId);
      
      // 必须是登录玩家
      if (!player || !roomPlayer || !roomPlayer.odId) return context;
      if (player.health <= 0) return context;

      const { itemId } = message;
      const LIMITS = { medkit: 2, super_medkit: 1 };
      
      if (!LIMITS[itemId]) return context;
      
      // 初始化 usage 如果不存在 (兼容旧代码)
      if (!player.itemUsage) player.itemUsage = { medkit: 0, super_medkit: 0 };
      
      if (player.itemUsage[itemId] >= LIMITS[itemId]) return context;

      // 尝试扣除物品
      if (consumeItem(roomPlayer.odId, itemId)) {
        player.itemUsage[itemId]++;
        const maxHealth = player.tankType?.maxHealth || 100;
        
        if (itemId === 'medkit') {
          player.health = Math.min(maxHealth, player.health + maxHealth * 0.2);
        } else if (itemId === 'super_medkit') {
          player.health = maxHealth;
        }
        
        broadcast(currentRoom, {
          type: 'itemUsed',
          playerId,
          itemId,
          health: player.health,
          itemUsage: player.itemUsage
        });
      }
      break;
    }

    case 'bulletHit': {
      if (!currentRoom || !playerId) return context;
      const room = rooms.get(currentRoom);
      if (!room || room.gameState.gameOver) return context;

      const targetPlayer = room.gameState.players[message.targetId];
      if (!targetPlayer) return context;

      // 找到子弹以获取射击者ID
      const bullet = room.gameState.bullets.find(b => b.id === message.bulletId);
      const shooterId = bullet?.playerId;
      
      // 获取射击者的伤害值
      const shooter = shooterId ? room.gameState.players[shooterId] : null;
      const damage = shooter?.tankType?.damage || 20;
      targetPlayer.health -= damage;
      room.gameState.bullets = room.gameState.bullets.filter(b => b.id !== message.bulletId);

      // 寒冰坦克特效处理
      let iceEffect = null;
      if (shooter?.tankType?.special === 'ice') {
        const now = Date.now();
        const freezeChance = shooter.tankType.freezeChance || 0.01;
        const isFreeze = Math.random() < freezeChance;
        
        if (isFreeze) {
          // 冰冻效果
          iceEffect = {
            type: 'freeze',
            duration: shooter.tankType.freezeDuration || 2000,
            endTime: now + (shooter.tankType.freezeDuration || 2000)
          };
          targetPlayer.freezeUntil = iceEffect.endTime;
        } else {
          // 减速效果
          iceEffect = {
            type: 'slow',
            duration: shooter.tankType.slowDuration || 3000,
            factor: shooter.tankType.slowFactor || 0.5,
            endTime: now + (shooter.tankType.slowDuration || 3000)
          };
          targetPlayer.slowUntil = iceEffect.endTime;
          targetPlayer.slowFactor = iceEffect.factor;
        }
      }

      broadcast(currentRoom, {
        type: 'playerHit',
        targetId: message.targetId,
        health: targetPlayer.health,
        bulletId: message.bulletId,
        iceEffect: iceEffect
      });

      if (targetPlayer.health <= 0) {
        room.gameState.gameOver = true;
        // 胜利者是射击者，不是被击中者
        const winnerId = shooterId || (message.targetId === 1 ? 2 : 1);
        room.gameState.winner = winnerId;

        broadcast(currentRoom, {
          type: 'gameOver',
          winner: winnerId
        });
      }
      break;
    }

    // 激光命中处理
    case 'laserHit': {
      if (!currentRoom || !playerId) return context;
      const room = rooms.get(currentRoom);
      if (!room || room.gameState.gameOver) return context;

      const targetPlayer = room.gameState.players[message.targetId];
      if (!targetPlayer) return context;

      // 应用激光伤害
      const damage = message.damage || 80;
      targetPlayer.health -= damage;

      broadcast(currentRoom, {
        type: 'playerHit',
        targetId: message.targetId,
        health: targetPlayer.health,
        laserId: message.laserId
      });

      if (targetPlayer.health <= 0) {
        room.gameState.gameOver = true;
        // 找到激光发射者作为胜利者
        const laser = room.gameState.lasers?.find(l => l.id === message.laserId);
        const winnerId = laser?.playerId || (message.targetId === 1 ? 2 : 1);
        room.gameState.winner = winnerId;

        broadcast(currentRoom, {
          type: 'gameOver',
          winner: winnerId
        });
      }
      break;
    }

    // 火焰命中处理
    case 'flameHit': {
      if (!currentRoom || !playerId) return context;
      const room = rooms.get(currentRoom);
      if (!room || room.gameState.gameOver) return context;

      const targetPlayer = room.gameState.players[message.targetId];
      if (!targetPlayer) return context;

      // 应用火焰持续伤害
      const damage = message.damage || 20;
      targetPlayer.health -= damage;

      broadcast(currentRoom, {
        type: 'playerHit',
        targetId: message.targetId,
        health: targetPlayer.health,
        flameId: message.flameId
      });

      if (targetPlayer.health <= 0) {
        room.gameState.gameOver = true;
        // 找到火焰发射者作为胜利者
        const flame = room.gameState.flames?.find(f => f.id === message.flameId);
        const winnerId = flame?.playerId || (message.targetId === 1 ? 2 : 1);
        room.gameState.winner = winnerId;

        broadcast(currentRoom, {
          type: 'gameOver',
          winner: winnerId
        });
      }
      break;
    }

    case 'restart': {
      if (!currentRoom) return context;
      const room = rooms.get(currentRoom);
      if (!room) return context;

      room.gameState = createGameState();
      room.gameState.gameStarted = true;

      const startPositions = {
        1: { x: 100, y: GAME_HEIGHT / 2, angle: 0, color: '#4CAF50' },
        2: { x: GAME_WIDTH - 100, y: GAME_HEIGHT / 2, angle: Math.PI, color: '#2196F3' }
      };

      room.players.forEach((player, id) => {
        room.gameState.players[id] = {
          ...startPositions[id],
          health: 100,
          score: 0,
          lastShot: 0,
          itemUsage: { medkit: 0, super_medkit: 0 }
        };
      });

      broadcast(currentRoom, {
        type: 'gameRestart',
        gameState: room.gameState
      });
      break;
    }
  }

  return context;
}

// ==================== 处理加入房间 ====================
function handleJoin(ws, context) {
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
  const playerId = room.players.size === 0 ? 1 : 2;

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

  ws.send(JSON.stringify({
    type: 'joined',
    playerId,
    roomId,
    gameState: room.gameState
  }));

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

  return { currentRoom: roomId, playerId };
}

// ==================== 处理断开连接 ====================
function handleDisconnect(context) {
  const { currentRoom, playerId } = context;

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
}

// ==================== 从大厅创建对战 ====================
function createBattleFromLobby(player1Data, player2Data) {
  const roomId = 'battle_' + Date.now();
  const gameState = createGameState();
  gameState.gameStarted = true;

  // 获取坦克类型的生命值
  const p1TankType = normalizeTankType(player1Data.tankType) || player1Data.tankType;
  const p2TankType = normalizeTankType(player2Data.tankType) || player2Data.tankType;
  const p1MaxHealth = p1TankType?.maxHealth || 100;
  const p2MaxHealth = p2TankType?.maxHealth || 100;

  gameState.players[1] = {
    x: 100,
    y: GAME_HEIGHT / 2,
    angle: 0,
    color: player1Data.color,
    tankType: p1TankType,
    health: p1MaxHealth,
    lastShot: 0,
    ammo: p1TankType?.maxAmmo || 8,
    reloading: false,
    reloadStartTime: 0,
    itemUsage: { medkit: 0, super_medkit: 0 }
  };

  gameState.players[2] = {
    x: GAME_WIDTH - 100,
    y: GAME_HEIGHT / 2,
    angle: Math.PI,
    color: player2Data.color,
    tankType: p2TankType,
    health: p2MaxHealth,
    lastShot: 0,
    ammo: p2TankType?.maxAmmo || 8,
    reloading: false,
    reloadStartTime: 0,
    itemUsage: { medkit: 0, super_medkit: 0 }
  };

  const room = {
    players: new Map([
      [1, { ws: player1Data.ws, id: 1, odId: player1Data.odId }],
      [2, { ws: player2Data.ws, id: 2, odId: player2Data.odId }],
    ]),
    gameState,
    fromLobby: true,
  };

  rooms.set(roomId, room);

  // 通知双方
  player1Data.ws.send(JSON.stringify({
    type: 'battleStart',
    roomId,
    playerId: 1,
    gameState,
  }));

  player2Data.ws.send(JSON.stringify({
    type: 'battleStart',
    roomId,
    playerId: 2,
    gameState,
  }));

  return { roomId, room };
}

module.exports = {
  rooms,
  handleBattleMessage,
  handleDisconnect,
  createBattleFromLobby,
};
