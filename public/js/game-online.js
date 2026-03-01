import { GAME_WIDTH, GAME_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT, TANK_SIZE, BULLET_SIZE, MOVE_SPEED, ROTATION_SPEED, COLORS } from './constants.js';
import {
  gameState,
  keys,
  ws,
  myPlayerId,
  setGameMode,
  setWebSocket,
  setMyPlayerId,
  setGameState,
} from './state.js';
import { checkObstacleCollision, checkTankCollision } from './collision.js';
import { showScreen, updateHealthUI, updateWaitingScreen, showGameOver, updateAmmoUI } from './ui.js';
import { draw } from './renderer.js';
import { showVirtualControls, hideVirtualControls, joystickState } from './virtual-joystick.js';

// ==================== 开始联机游戏 ====================
export function startOnlineGame() {
  setGameMode("online");
  showScreen("waiting");
  updateWaitingScreen("连接中...", "正在连接服务器...");
  connectOnline();
}

// ==================== 从大厅初始化对战 ====================
/**
 * @param {WebSocket} socket 
 * @param {any} startMessage 
 */
export function initBattleFromLobby(socket, startMessage) {
  setGameMode("online");
  setWebSocket(socket);
  setupSocket(socket);

  // 发送确认消息给服务器，以便更新服务器端的 context (roomId 等)
  if (startMessage && startMessage.roomId) {
    socket.send(JSON.stringify({
      type: "confirmBattleStart",
      roomId: startMessage.roomId,
      playerId: startMessage.playerId
    }));
  }
  
  // 处理启动消息
  if (startMessage) {
    handleOnlineMessage(startMessage);
  }
}

// ==================== 连接服务器 ====================
function connectOnline() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${protocol}//${location.host}`);
  setWebSocket(socket);
  setupSocket(socket);

  socket.onopen = () => {
    updateWaitingScreen("已连接", "正在加入游戏...");
    socket.send(JSON.stringify({ type: "join" }));
  };
}

/**
 * @param {WebSocket} socket 
 */
function setupSocket(socket) {
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    handleOnlineMessage(message);
  };

  socket.onclose = () => {
    showScreen("waiting");
    updateWaitingScreen("连接断开", "请刷新页面重新连接");
  };
}

// ==================== 处理服务器消息 ====================
/**
 * @param {any} message 
 */
function handleOnlineMessage(message) {
  switch (message.type) {
    case "joined":
      setMyPlayerId(message.playerId);
      setGameState(message.gameState);
      break;

    case "waiting":
      updateWaitingScreen("等待对手", message.message);
      break;

    case "gameStart":
      setGameState(message.gameState);
      // 设置默认颜色
      for (let id in gameState.players) {
        gameState.players[id].color = id === "1" ? COLORS[0] : COLORS[1];
        gameState.players[id].tankType = { maxHealth: 100, maxAmmo: 8 }; // 默认坦克属性
      }
      showScreen("game");
      updateHealthUI();
      updateAmmoUI();
      updateItemUI();
      showVirtualControls();
      onlineGameLoop();
      break;

    case "battleStart":
      setMyPlayerId(message.playerId);
      setGameState(message.gameState);
      // 确保特效数组已初始化
      if (!gameState.lasers) gameState.lasers = [];
      if (!gameState.flames) gameState.flames = [];
      showScreen("game");
      updateHealthUI();
      updateAmmoUI();
      updateItemUI();
      showVirtualControls();
      onlineGameLoop();
      break;

    case "playerMoved":
      if (gameState.players[message.playerId]) {
        gameState.players[message.playerId].x = message.x;
        gameState.players[message.playerId].y = message.y;
        gameState.players[message.playerId].angle = message.angle;
      }
      break;

    case "bulletFired":
      gameState.bullets.push(message.bullet);
      updateAmmoUI(); // 更新其他玩家的子弹UI（可选）
      break;

    case "laserFired":
      if (!gameState.lasers) gameState.lasers = [];
      gameState.lasers.push(message.laser);
      break;

    case "flameFired":
      if (!gameState.flames) gameState.flames = [];
      gameState.flames.push(message.flame);
      break;

    case "playerHit":
      if (gameState.players[message.targetId]) {
        gameState.players[message.targetId].health = message.health;
        
        // 处理冰效果
        if (message.iceEffect) {
          const target = gameState.players[message.targetId];
          const now = Date.now();
          if (message.iceEffect.type === 'freeze') {
            target.freezeUntil = now + message.iceEffect.duration;
          } else if (message.iceEffect.type === 'slow') {
            target.slowUntil = now + message.iceEffect.duration;
            target.slowFactor = message.iceEffect.factor;
          }
        }
      }
      gameState.bullets = gameState.bullets.filter((b) => b.id !== message.bulletId);
      updateHealthUI();
      break;

    case "gameOver":
      gameState.gameOver = true;
      hideVirtualControls();
      showGameOver(message.winner);
      break;

    case "playerLeft":
      hideVirtualControls();
      showScreen("waiting");
      updateWaitingScreen("对手离开", "等待新玩家加入...");
      gameState.gameStarted = false;
      break;

    case "gameRestart":
      setGameState(message.gameState);
      // 重启时重置特效数组
      gameState.lasers = [];
      gameState.flames = [];
      for (let id in gameState.players) {
        gameState.players[id].color = id === "1" ? COLORS[0] : COLORS[1];
      }
      showScreen("game");
      updateHealthUI();
      updateAmmoUI();
      updateItemUI();
      showVirtualControls();
      onlineGameLoop();
      break;

    case "itemUsed":
      if (gameState.players[message.playerId]) {
        gameState.players[message.playerId].health = message.health;
        // 如果是自己，更新 usage 并减少本地库存显示
        if (message.playerId === myPlayerId && message.itemUsage) {
           gameState.players[myPlayerId].itemUsage = message.itemUsage;
           // 本地减少库存(UI显示用，实际数据下次profile同步会更新)
           import('./profile.js').then(m => {
             const p = m.getPlayerProfile();
             if (p && p.inventory && p.inventory[message.itemId] > 0) {
               p.inventory[message.itemId]--;
               updateItemUI();
             }
           });
        }
      }
      updateHealthUI();
      break;

    case "profileUpdate":
      // 更新个人档案（金币、击杀等）- 只更新本地状态，不发送请求
      import('./state.js').then(state => {
        state.setPlayerProfile(message.profile);
      });
      import('./ui.js').then(ui => {
        ui.updateProfileUI(message.profile);
      });
      break;
  }
}

// ==================== 联机游戏循环 ====================
function onlineGameLoop() {
  onlineUpdate();
  draw();
  if (!gameState.gameOver && gameState.gameStarted) {
    requestAnimationFrame(onlineGameLoop);
  }
}

// ==================== 联机更新逻辑 ====================
function onlineUpdate() {
  if (!gameState.gameStarted || gameState.gameOver || !myPlayerId) return;

  const player = gameState.players[myPlayerId];
  if (!player) return;

  // 检查换弹
  checkReload(player);

  const now = Date.now();
  
  // 检查冰冻状态 - 冰冻时无法移动、转向、射击
  const isFrozen = player.freezeUntil && now < player.freezeUntil;
  
  // 计算减速因子
  let speedMultiplier = 1;
  if (player.slowUntil && now < player.slowUntil) {
    speedMultiplier = player.slowFactor || 0.5;
  }

  const playerKeys = keys.p1;
  let moved = false;
  let newX = player.x;
  let newY = player.y;

  // 如果被冰冻，跳过移动逻辑
  if (!isFrozen) {
    // 虚拟摇杆直接方向控制（优先于键盘）
    if (joystickState.active) {
      // 直接设置坦克朝向为摇杆方向
      player.angle = joystickState.angle;
      // 按摇杆幅度移动（考虑减速）
      const speed = MOVE_SPEED * joystickState.magnitude * speedMultiplier;
      newX += Math.cos(joystickState.angle) * speed;
      newY += Math.sin(joystickState.angle) * speed;
      moved = true;
    } else {
      // 键盘控制（原有逻辑）
      // 旋转
      if (playerKeys.left) {
        player.angle -= ROTATION_SPEED;
        moved = true;
      }
      if (playerKeys.right) {
        player.angle += ROTATION_SPEED;
        moved = true;
      }

      // 移动（考虑减速）
      const adjustedSpeed = MOVE_SPEED * speedMultiplier;
      if (playerKeys.up) {
        newX += Math.cos(player.angle) * adjustedSpeed;
        newY += Math.sin(player.angle) * adjustedSpeed;
        moved = true;
      }
      if (playerKeys.down) {
        newX -= Math.cos(player.angle) * adjustedSpeed;
        newY -= Math.sin(player.angle) * adjustedSpeed;
        moved = true;
      }
    }
  }

  newX = Math.max(TANK_SIZE / 2, Math.min(WORLD_WIDTH - TANK_SIZE / 2, newX));
  newY = Math.max(TANK_SIZE / 2, Math.min(WORLD_HEIGHT - TANK_SIZE / 2, newY));

  if (!checkObstacleCollision(newX, newY) && !checkTankCollision(newX, newY, myPlayerId)) {
    player.x = newX;
    player.y = newY;
  }

  if (moved && ws) {
    ws.send(JSON.stringify({
      type: "move",
      x: player.x,
      y: player.y,
      angle: player.angle,
    }));
  }

  // 射击（冰冻时无法射击）
  if (playerKeys.shoot && !isFrozen) {
    shoot(player);
  }

  // 更新子弹位置（客户端预测）
  updateOnlineBullets();
  
  // 更新激光和火焰
  updateLasers();
  updateFlames();
}

// ==================== 射击逻辑 ====================
function shoot(player) {
  if (!ws || player.reloading) return;
  if (player.ammo <= 0) {
    startReload(player);
    return;
  }

  const now = Date.now();
  // 使用 tankType.fireRate 检查射速，默认 500ms
  const fireRate = player.tankType?.fireRate || 500;
  if (now - player.lastShot < fireRate) return;
  
  // 客户端先行减少子弹
  player.lastShot = now;
  player.ammo--;
  updateAmmoUI();

  // 发送射击请求
  ws.send(JSON.stringify({ type: "shoot" }));

  if (player.ammo <= 0) {
    startReload(player);
  }
}

// ==================== 开始换弹 ====================
function startReload(player) {
  if (player.reloading) return;
  player.reloading = true;
  player.reloadStartTime = Date.now();
  updateAmmoUI();
}

// ==================== 检查换弹完成 ====================
function checkReload(player) {
  if (player.reloading) {
    const elapsed = Date.now() - player.reloadStartTime;
    const reloadTime = player.tankType?.reloadTime || 3000;
    if (elapsed >= reloadTime) {
      player.reloading = false;
      player.ammo = player.tankType?.maxAmmo || 8;
      updateAmmoUI();
    } else {
        // 换弹过程中持续更新UI以显示进度条
        updateAmmoUI();
    }
  }
}

// ==================== 更新联机子弹 ====================
function updateOnlineBullets() {
  for (let i = gameState.bullets.length - 1; i >= 0; i--) {
    const bullet = gameState.bullets[i];
    bullet.x += Math.cos(bullet.angle) * bullet.speed;
    bullet.y += Math.sin(bullet.angle) * bullet.speed;

    if (bullet.x < 0 || bullet.x > WORLD_WIDTH || bullet.y < 0 || bullet.y > WORLD_HEIGHT) {
      gameState.bullets.splice(i, 1);
      continue;
    }

    // 障碍物碰撞
    for (const obs of gameState.obstacles) {
      if (bullet.x > obs.x && bullet.x < obs.x + obs.width &&
          bullet.y > obs.y && bullet.y < obs.y + obs.height) {
        gameState.bullets.splice(i, 1);
        break;
      }
    }
  }

  // 检测子弹击中自己
  const player = gameState.players[myPlayerId];
  if (!player) return;

  for (let i = gameState.bullets.length - 1; i >= 0; i--) {
    const bullet = gameState.bullets[i];
    if (bullet.playerId !== myPlayerId) {
      const dx = bullet.x - player.x;
      const dy = bullet.y - player.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < TANK_SIZE / 2 + BULLET_SIZE / 2) {
        if (ws) {
          ws.send(JSON.stringify({
            type: "bulletHit",
            bulletId: bullet.id,
            targetId: myPlayerId,
          }));
        }
        gameState.bullets.splice(i, 1);
      }
    }
  }
}

// ==================== 更新激光 ====================
function updateLasers() {
  if (!gameState.lasers) return;
  const now = Date.now();
  const player = gameState.players[myPlayerId];
  if (!player) return;

  // 清理过期激光
  for (let i = gameState.lasers.length - 1; i >= 0; i--) {
    const laser = gameState.lasers[i];
    if (now - laser.startTime >= laser.duration) {
      gameState.lasers.splice(i, 1);
      continue;
    }
    
    // 如果是敌方激光，检测是否击中自己
    if (laser.playerId !== myPlayerId) {
      // 检测玩家是否在激光射线上
      // 使用点到直线距离判断
      const dx = Math.cos(laser.angle);
      const dy = Math.sin(laser.angle);
      
      // 从激光发射点到玩家的向量
      const px = player.x - laser.x;
      const py = player.y - laser.y;
      
      // 投影长度（激光方向上的距离）
      const projection = px * dx + py * dy;
      
      // 获取激光射程（默认600）
      const laserRange = laser.range || 600;
      
      // 只有在激光前方且在射程内才算命中
      if (projection > 0 && projection < laserRange) {
        // 到激光线的垂直距离
        const perpDist = Math.abs(px * dy - py * dx);
        
        // 如果垂直距离小于坦克半径，则被激光击中
        if (perpDist < TANK_SIZE / 2) {
          // 发送激光命中消息（只发送一次）
          if (!laser.hasHitLocal) {
            laser.hasHitLocal = true;
            if (ws) {
              ws.send(JSON.stringify({
                type: "laserHit",
                laserId: laser.id,
                targetId: myPlayerId,
                damage: laser.damage
              }));
            }
          }
        }
      }
    }
  }
}

// ==================== 更新火焰 ====================
function updateFlames() {
  if (!gameState.flames) return;
  const now = Date.now();
  const player = gameState.players[myPlayerId];
  if (!player) return;

  // 清理过期火焰
  for (let i = gameState.flames.length - 1; i >= 0; i--) {
    const flame = gameState.flames[i];
    if (now - flame.startTime >= flame.duration) {
      gameState.flames.splice(i, 1);
      continue;
    }
    
    // 如果是敌方火焰，检测是否在火焰范围内
    if (flame.playerId !== myPlayerId) {
      // 火焰范围：锥形区域，角度30度，长度3倍坦克大小
      const flameLength = TANK_SIZE * 3;
      const flameSpread = Math.PI / 6; // 30度
      
      // 从火焰发射点到玩家的向量
      const px = player.x - flame.x;
      const py = player.y - flame.y;
      const dist = Math.sqrt(px * px + py * py);
      
      // 检测距离
      if (dist < flameLength + TANK_SIZE / 2) {
        // 检测角度
        const angleToPlayer = Math.atan2(py, px);
        let angleDiff = angleToPlayer - flame.angle;
        // 规范化角度差
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        
        if (Math.abs(angleDiff) < flameSpread) {
          // 在火焰范围内，检查是否该受到伤害
          const lastTick = flame.lastLocalTick || 0;
          if (now - lastTick >= flame.tickInterval) {
            flame.lastLocalTick = now;
            if (ws) {
              ws.send(JSON.stringify({
                type: "flameHit",
                flameId: flame.id,
                targetId: myPlayerId,
                damage: flame.damagePerTick
              }));
            }
          }
        }
      }
    }
  }
}

// ==================== 重新开始联机游戏 ====================
export function restartOnlineGame() {
  if (ws) {
    ws.send(JSON.stringify({ type: "restart" }));
  }
}

// ==================== 道具使用与UI ====================
window.useItem = (itemId) => {
  if (!ws || !gameState.gameStarted || gameState.gameOver) return;
  if (!myPlayerId) return;
  
  // 发送使用请求
  ws.send(JSON.stringify({
    type: "useItem",
    itemId
  }));
};

function updateItemUI() {
  const controls = document.getElementById("itemControls");
  if (!controls) return;
  
  // 仅在联机模式且自己存在时显示
  if (gameState.gameStarted && !gameState.gameOver && myPlayerId) {
    controls.style.display = "flex";
    
    // 更新数量与状态
    import('./profile.js').then(m => {
      const p = m.getPlayerProfile();
      if (p && p.inventory) {
        const myPlayer = gameState.players[myPlayerId];
        const usage = myPlayer?.itemUsage || { medkit: 0, super_medkit: 0 };
        
        updateItemButton("btnMedkit", "countMedkit", p.inventory.medkit || 0, usage.medkit, 2);
        updateItemButton("btnSuperMedkit", "countSuperMedkit", p.inventory.super_medkit || 0, usage.super_medkit, 1);
      }
    });
  } else {
    controls.style.display = "none";
  }
}

function updateItemButton(btnId, countId, inventoryCount, usageCount, limit) {
  const btn = /** @type {HTMLButtonElement} */ (document.getElementById(btnId));
  const countEl = document.getElementById(countId);
  if (!btn || !countEl) return;
  
  countEl.textContent = inventoryCount;
  
  if (inventoryCount <= 0 || usageCount >= limit) {
    btn.disabled = true;
    btn.style.opacity = "0.5";
    btn.title = inventoryCount <= 0 ? "库存不足" : "本局使用次数已达上限";
  } else {
    btn.disabled = false;
    btn.style.opacity = "1";
    btn.title = `本局已用: ${usageCount}/${limit}`;
  }
}
