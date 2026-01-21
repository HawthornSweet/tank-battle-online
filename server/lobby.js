const WebSocket = require('ws');
const { TANK_SIZE, GAME_WIDTH, GAME_HEIGHT } = require('./utils');
const { addKillReward } = require('./player-store');

// ==================== 大厅常量（与单机模式相同尺寸） ====================
const LOBBY_WIDTH = GAME_WIDTH;
const LOBBY_HEIGHT = GAME_HEIGHT;
const INVITE_COOLDOWN = 10000; // 10秒冷却
const SCARECROW_SIZE = TANK_SIZE * 0.9;
const SCARECROW_SPEED = 96; // px/s
const SCARECROW_TICK_MS = 33;

// ==================== 大厅状态 ====================
const lobby = {
  players: new Map(), // odId -> playerData
  bullets: [],
  nextPlayerId: 1,
};

// 邀请冷却 (key: `${fromId}_${toId}`, value: timestamp)
const inviteCooldowns = new Map();

// 待处理邀请 (key: odId, value: { fromOdId, timestamp })
const pendingInvites = new Map();

// ==================== 稻草人状态 ====================
const scarecrow = createScarecrow();
let scarecrowLoopId = null;

function createScarecrow() {
  const margin = SCARECROW_SIZE;
  const spawnX = margin + Math.random() * (LOBBY_WIDTH - margin * 2);
  const spawnY = margin + Math.random() * (LOBBY_HEIGHT - margin * 2);
  const angle = Math.random() * Math.PI * 2;

  return {
    x: spawnX,
    y: spawnY,
    vx: Math.cos(angle) * SCARECROW_SPEED,
    vy: Math.sin(angle) * SCARECROW_SPEED,
    size: SCARECROW_SIZE,
  };
}

function getScarecrowState() {
  return {
    x: scarecrow.x,
    y: scarecrow.y,
    vx: scarecrow.vx,
    vy: scarecrow.vy,
    size: scarecrow.size,
  };
}

function updateScarecrow(dtSeconds) {
  scarecrow.x += scarecrow.vx * dtSeconds;
  scarecrow.y += scarecrow.vy * dtSeconds;

  const padding = scarecrow.size;
  const minX = padding;
  const maxX = LOBBY_WIDTH - padding;
  const minY = padding;
  const maxY = LOBBY_HEIGHT - padding;

  if (scarecrow.x <= minX || scarecrow.x >= maxX) {
    scarecrow.vx *= -1;
    scarecrow.x = Math.max(minX, Math.min(maxX, scarecrow.x));
  }

  if (scarecrow.y <= minY || scarecrow.y >= maxY) {
    scarecrow.vy *= -1;
    scarecrow.y = Math.max(minY, Math.min(maxY, scarecrow.y));
  }
}

function startScarecrowLoop() {
  if (scarecrowLoopId) return;
  let lastUpdate = Date.now();

  scarecrowLoopId = setInterval(() => {
    const now = Date.now();
    const dtSeconds = Math.min(0.2, (now - lastUpdate) / 1000);
    lastUpdate = now;

    updateScarecrow(dtSeconds);

    if (lobby.players.size > 0) {
      broadcastToLobby({
        type: 'lobbyScarecrowUpdate',
        scarecrow: getScarecrowState(),
      });
    }
  }, SCARECROW_TICK_MS);
}

// ==================== 生成玩家ID ====================
function generatePlayerId() {
  return lobby.nextPlayerId++;
}

// ==================== 广播给大厅所有玩家 ====================
function broadcastToLobby(message, excludeId = null) {
  lobby.players.forEach((player, odId) => {
    if (odId !== excludeId && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(JSON.stringify(message));
    }
  });
}

// ==================== 获取大厅玩家状态 ====================
function getLobbyPlayersState() {
  const players = {};
  lobby.players.forEach((player, odId) => {
    players[odId] = {
      id: player.id,
      x: player.x,
      y: player.y,
      angle: player.angle,
      color: player.color,
      tankType: player.tankType,
    };
  });
  return players;
}

// ==================== 处理大厅消息 ====================
function handleLobbyMessage(ws, message, context) {
  switch (message.type) {
    case 'joinLobby': {
      startScarecrowLoop();
      const odId = generatePlayerId();
      const spawnX = 100 + Math.random() * (LOBBY_WIDTH - 200);
      const spawnY = 100 + Math.random() * (LOBBY_HEIGHT - 200);

      const playerData = {
        ws,
        id: odId,
        odId,
        x: spawnX,
        y: spawnY,
        angle: Math.random() * Math.PI * 2,
        color: message.color || { primary: '#4CAF50', light: '#81C784', dark: '#388E3C', name: '绿色' },
        tankType: message.tankType || { id: 'assault', name: '突击型', maxHealth: 100, maxAmmo: 8 },
      };

      lobby.players.set(odId, playerData);

      // 发送加入成功
      ws.send(JSON.stringify({
        type: 'lobbyJoined',
        odId,
        x: spawnX,
        y: spawnY,
        angle: playerData.angle,
        players: getLobbyPlayersState(),
        lobbySize: { width: LOBBY_WIDTH, height: LOBBY_HEIGHT },
        scarecrow: getScarecrowState(),
      }));

      // 广播新玩家
      broadcastToLobby({
        type: 'playerJoinedLobby',
        player: {
          id: odId,
          x: spawnX,
          y: spawnY,
          angle: playerData.angle,
          color: playerData.color,
          tankType: playerData.tankType,
        },
      }, odId);

      return { ...context, odId, inLobby: true };
    }

    case 'lobbyMove': {
      const { odId } = context;
      if (!odId || !lobby.players.has(odId)) return context;

      const player = lobby.players.get(odId);
      player.x = Math.max(TANK_SIZE / 2, Math.min(LOBBY_WIDTH - TANK_SIZE / 2, message.x));
      player.y = Math.max(TANK_SIZE / 2, Math.min(LOBBY_HEIGHT - TANK_SIZE / 2, message.y));
      player.angle = message.angle;

      broadcastToLobby({
        type: 'lobbyPlayerMoved',
        odId,
        x: player.x,
        y: player.y,
        angle: player.angle,
      }, odId);
      break;
    }

    case 'lobbyShoot': {
      const { odId } = context;
      if (!odId || !lobby.players.has(odId)) return context;

      const player = lobby.players.get(odId);
      const bullet = {
        id: Date.now() + '_' + odId,
        odId,
        x: player.x + Math.cos(player.angle) * (TANK_SIZE / 2 + 5),
        y: player.y + Math.sin(player.angle) * (TANK_SIZE / 2 + 5),
        angle: player.angle,
        speed: 8,
      };

      // 广播子弹（大厅无伤害）
      broadcastToLobby({
        type: 'lobbyBulletFired',
        bullet,
      });
      break;
    }

    case 'updateTank': {
      const { odId } = context;
      if (!odId || !lobby.players.has(odId)) return context;

      const player = lobby.players.get(odId);
      if (message.color) player.color = message.color;
      if (message.tankType) player.tankType = message.tankType;

      broadcastToLobby({
        type: 'lobbyPlayerUpdated',
        odId,
        color: player.color,
        tankType: player.tankType,
      }, odId);
      break;
    }

    case 'inviteBattle': {
      const { odId } = context;
      if (!odId || !lobby.players.has(odId)) return context;

      const targetOdId = message.targetOdId;
      const targetPlayer = lobby.players.get(targetOdId);
      if (!targetPlayer) return context;

      // 检查冷却
      const cooldownKey = `${odId}_${targetOdId}`;
      const lastInvite = inviteCooldowns.get(cooldownKey);
      if (lastInvite && Date.now() - lastInvite < INVITE_COOLDOWN) {
        ws.send(JSON.stringify({
          type: 'inviteCooldown',
          remainingSeconds: Math.ceil((INVITE_COOLDOWN - (Date.now() - lastInvite)) / 1000),
        }));
        return context;
      }

      const inviter = lobby.players.get(odId);

      // 发送邀请给目标
      targetPlayer.ws.send(JSON.stringify({
        type: 'battleInvite',
        fromOdId: odId,
        fromName: `玩家${odId}`,
        fromColor: inviter.color,
      }));

      // 记录待处理邀请
      pendingInvites.set(targetOdId, { fromOdId: odId, timestamp: Date.now() });

      ws.send(JSON.stringify({
        type: 'inviteSent',
        targetOdId,
      }));
      break;
    }

    case 'respondInvite': {
      const { odId } = context;
      const fromOdId = message.fromOdId;
      const accepted = message.accepted;

      const inviter = lobby.players.get(fromOdId);
      if (!inviter) return context;

      // 清除待处理邀请
      pendingInvites.delete(odId);

      if (accepted) {
        // 接受邀请 - 返回双方信息，让客户端进入选择阶段
        const responder = lobby.players.get(odId);

        inviter.ws.send(JSON.stringify({
          type: 'inviteAccepted',
          opponentOdId: odId,
          opponentColor: responder.color,
          opponentTankType: responder.tankType,
        }));

        ws.send(JSON.stringify({
          type: 'inviteAccepted',
          opponentOdId: fromOdId,
          opponentColor: inviter.color,
          opponentTankType: inviter.tankType,
        }));

        // 标记双方准备进入对战
        inviter.preparingBattle = { opponentOdId: odId };
        responder.preparingBattle = { opponentOdId: fromOdId };
      } else {
        // 拒绝邀请
        inviteCooldowns.set(`${fromOdId}_${odId}`, Date.now());

        inviter.ws.send(JSON.stringify({
          type: 'inviteRejected',
          targetOdId: odId,
        }));
      }
      break;
    }

    case 'startBattle': {
      const { odId } = context;
      const player = lobby.players.get(odId);
      if (!player || !player.preparingBattle) return context;

      const opponentOdId = player.preparingBattle.opponentOdId;
      const opponent = lobby.players.get(opponentOdId);
      if (!opponent) return context;

      // 保存对战配置
      player.battleColor = message.color || player.color;
      player.battleTankType = message.tankType || player.tankType;
      player.battleReady = true;

      // 检查对手是否也准备好了
      if (opponent.battleReady) {
        // 双方都准备好，启动对战
        return {
          ...context,
          startBattleWith: opponentOdId,
          battleConfig: {
            player1: { odId, color: player.battleColor, tankType: player.battleTankType, ws: player.ws },
            player2: { odId: opponentOdId, color: opponent.battleColor, tankType: opponent.battleTankType, ws: opponent.ws },
          },
        };
      }
      break;
    }

    case 'leaveLobby': {
      const { odId } = context;
      if (odId && lobby.players.has(odId)) {
        lobby.players.delete(odId);
        broadcastToLobby({ type: 'playerLeftLobby', odId });
      }
      return { ...context, odId: null, inLobby: false };
    }
  }

  return context;
}

// ==================== 处理断开连接 ====================
function handleLobbyDisconnect(context) {
  const { odId } = context;
  if (odId && lobby.players.has(odId)) {
    lobby.players.delete(odId);
    broadcastToLobby({ type: 'playerLeftLobby', odId });
  }
}

// ==================== 从大厅移除玩家（进入对战时） ====================
function removeFromLobby(odId) {
  if (lobby.players.has(odId)) {
    lobby.players.delete(odId);
    broadcastToLobby({ type: 'playerLeftLobby', odId });
  }
}

// ==================== 返回大厅 ====================
function returnToLobby(ws, playerData) {
  startScarecrowLoop();
  const odId = generatePlayerId();
  const spawnX = 100 + Math.random() * (LOBBY_WIDTH - 200);
  const spawnY = 100 + Math.random() * (LOBBY_HEIGHT - 200);

  const newPlayerData = {
    ws,
    id: odId,
    odId,
    x: spawnX,
    y: spawnY,
    angle: Math.random() * Math.PI * 2,
    color: playerData.color,
    tankType: playerData.tankType,
  };

  lobby.players.set(odId, newPlayerData);

  ws.send(JSON.stringify({
    type: 'returnedToLobby',
    odId,
    x: spawnX,
    y: spawnY,
    angle: newPlayerData.angle,
    players: getLobbyPlayersState(),
    lobbySize: { width: LOBBY_WIDTH, height: LOBBY_HEIGHT },
    scarecrow: getScarecrowState(),
  }));

  broadcastToLobby({
    type: 'playerJoinedLobby',
    player: {
      id: odId,
      x: spawnX,
      y: spawnY,
      angle: newPlayerData.angle,
      color: newPlayerData.color,
      tankType: newPlayerData.tankType,
    },
  }, odId);

  return odId;
}

module.exports = {
  lobby,
  LOBBY_WIDTH,
  LOBBY_HEIGHT,
  handleLobbyMessage,
  handleLobbyDisconnect,
  removeFromLobby,
  returnToLobby,
};
