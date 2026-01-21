import { GAME_WIDTH, GAME_HEIGHT, TANK_SIZE, BULLET_SIZE } from './constants.js';
import {
  gameState,
  keys,
  selectedColors,
  selectedTanks,
  setGameMode,
  setColorSelectPhase,
  setSelectedColor,
  resetSelectedColors,
  setTankSelectPhase,
  setSelectedTank,
  resetSelectedTanks,
  colorSelectPhase,
  tankSelectPhase,
  generateObstacles,
} from './state.js';
import { checkObstacleCollision, checkTankCollision } from './collision.js';
import {
  showScreen,
  renderColorOptions,
  renderTankOptions,
  updateHealthUI,
  updateAmmoUI,
  updatePlayerLabels,
  updateCSSVariables,
  showGameOver,
  getElements,
} from './ui.js';
import { draw } from './renderer.js';

// ==================== 开始本地游戏 ====================
export function startLocalGame() {
  setGameMode("local");
  setColorSelectPhase(1);
  showScreen("colorSelect");
  renderColorOptions(handleColorSelect);
}

// ==================== 颜色选择处理 ====================
function handleColorSelect(color) {
  if (colorSelectPhase === 1) {
    setSelectedColor(1, color);
    setColorSelectPhase(2);
    renderColorOptions(handleColorSelect);
  } else if (colorSelectPhase === 2) {
    setSelectedColor(2, color);
    setColorSelectPhase(3);
    // 进入坦克选择
    setTankSelectPhase(1);
    showScreen("tankSelect");
    renderTankOptions(handleTankSelect);
  }
}

// ==================== 坦克选择处理 ====================
function handleTankSelect(tank) {
  if (tankSelectPhase === 1) {
    setSelectedTank(1, tank);
    setTankSelectPhase(2);
    renderTankOptions(handleTankSelect);
  } else if (tankSelectPhase === 2) {
    setSelectedTank(2, tank);
    setTankSelectPhase(3);
    initLocalGame();
  }
}

// ==================== 初始化本地游戏 ====================
function initLocalGame() {
  showScreen("game");
  updateCSSVariables();
  updatePlayerLabels();

  // 初始化游戏状态
  gameState.players = {
    1: {
      x: 100,
      y: GAME_HEIGHT / 2,
      angle: 0,
      color: selectedColors[1],
      tankType: selectedTanks[1],
      health: selectedTanks[1].maxHealth,
      lastShot: 0,
      ammo: selectedTanks[1].maxAmmo,
      reloading: false,
      reloadStartTime: 0,
    },
    2: {
      x: GAME_WIDTH - 100,
      y: GAME_HEIGHT / 2,
      angle: Math.PI,
      color: selectedColors[2],
      tankType: selectedTanks[2],
      health: selectedTanks[2].maxHealth,
      lastShot: 0,
      ammo: selectedTanks[2].maxAmmo,
      reloading: false,
      reloadStartTime: 0,
    },
  };

  gameState.bullets = [];
  gameState.lasers = [];
  gameState.flames = [];
  gameState.obstacles = generateObstacles();
  gameState.gameStarted = true;
  gameState.gameOver = false;

  updateHealthUI();
  updateAmmoUI();
  localGameLoop();
}

// ==================== 本地游戏循环 ====================
function localGameLoop() {
  localUpdate();
  draw();
  if (!gameState.gameOver) {
    requestAnimationFrame(localGameLoop);
  }
}

// ==================== 本地更新逻辑 ====================
function localUpdate() {
  if (!gameState.gameStarted || gameState.gameOver) return;

  // 检查换弹
  checkReload();
  updateAmmoUI();

  // 更新两个玩家
  updatePlayer(1, keys.p1);
  updatePlayer(2, keys.p2);

  // 射击
  if (keys.p1.shoot) shoot(1);
  if (keys.p2.shoot) shoot(2);

  // 更新子弹
  updateBullets();

  // 更新激光和火焰
  updateLasers();
  updateFlames();
}

// ==================== 更新玩家 ====================
function updatePlayer(playerId, playerKeys) {
  const player = gameState.players[playerId];
  if (!player || player.health <= 0 || !player.tankType) return;

  const moveSpeed = player.tankType.moveSpeed;
  const rotSpeed = player.tankType.rotationSpeed;

  // 旋转
  if (playerKeys.left) player.angle -= rotSpeed;
  if (playerKeys.right) player.angle += rotSpeed;

  // 移动
  let newX = player.x;
  let newY = player.y;

  if (playerKeys.up) {
    newX += Math.cos(player.angle) * moveSpeed;
    newY += Math.sin(player.angle) * moveSpeed;
  }
  if (playerKeys.down) {
    newX -= Math.cos(player.angle) * moveSpeed;
    newY -= Math.sin(player.angle) * moveSpeed;
  }

  // 边界检查
  newX = Math.max(TANK_SIZE / 2, Math.min(GAME_WIDTH - TANK_SIZE / 2, newX));
  newY = Math.max(TANK_SIZE / 2, Math.min(GAME_HEIGHT - TANK_SIZE / 2, newY));

  // 碰撞检查
  if (!checkObstacleCollision(newX, newY) && !checkTankCollision(newX, newY, playerId)) {
    player.x = newX;
    player.y = newY;
  }
}

// ==================== 射击 ====================
function shoot(playerId) {
  const player = gameState.players[playerId];
  if (!player || !player.tankType) return;

  if (player.reloading) return;
  if (player.ammo <= 0) {
    startReload(playerId);
    return;
  }

  const now = Date.now();
  if (now - player.lastShot < player.tankType.fireRate) return;
  player.lastShot = now;

  player.ammo--;

  const special = player.tankType.special;
  if (special === "laser") {
    if (!gameState.lasers) gameState.lasers = [];
    gameState.lasers.push({
      id: Date.now() + "_laser_" + playerId,
      playerId,
      x: player.x,
      y: player.y,
      angle: player.angle,
      startTime: now,
      duration: player.tankType.laserDuration || 1000,
      damage: player.tankType.damage || 80,
      hasHit: {},
    });
  } else if (special === "flame") {
    if (!gameState.flames) gameState.flames = [];
    gameState.flames.push({
      id: Date.now() + "_flame_" + playerId,
      playerId,
      x: player.x,
      y: player.y,
      angle: player.angle,
      startTime: now,
      duration: player.tankType.flameDuration || 2000,
      damagePerTick: player.tankType.damage || 20,
      tickInterval: player.tankType.flameDamageInterval || 800,
      lastDamageTick: {},
    });
  } else {
    const bullet = {
      id: Date.now() + "_" + playerId,
      playerId,
      x: player.x + Math.cos(player.angle) * (TANK_SIZE / 2 + 5),
      y: player.y + Math.sin(player.angle) * (TANK_SIZE / 2 + 5),
      angle: player.angle,
      speed: player.tankType.bulletSpeed,
      damage: player.tankType.damage,
    };
    gameState.bullets.push(bullet);
  }
  updateAmmoUI();

  if (player.ammo <= 0) {
    startReload(playerId);
  }
}

// ==================== 开始换弹 ====================
function startReload(playerId) {
  const player = gameState.players[playerId];
  if (!player || player.reloading) return;

  player.reloading = true;
  player.reloadStartTime = Date.now();
  updateAmmoUI();
}

// ==================== 检查换弹完成 ====================
function checkReload() {
  for (let id in gameState.players) {
    const player = gameState.players[id];
    if (player.reloading) {
      const elapsed = Date.now() - player.reloadStartTime;
      if (elapsed >= player.tankType.reloadTime) {
        player.reloading = false;
        player.ammo = player.tankType.maxAmmo;
        updateAmmoUI();
      }
    }
  }
}

// ==================== 更新子弹 ====================
function updateBullets() {
  for (let i = gameState.bullets.length - 1; i >= 0; i--) {
    const bullet = gameState.bullets[i];
    bullet.x += Math.cos(bullet.angle) * bullet.speed;
    bullet.y += Math.sin(bullet.angle) * bullet.speed;

    // 边界检查
    if (bullet.x < 0 || bullet.x > GAME_WIDTH || bullet.y < 0 || bullet.y > GAME_HEIGHT) {
      gameState.bullets.splice(i, 1);
      continue;
    }

    // 障碍物碰撞
    let hitObstacle = false;
    for (const obs of gameState.obstacles) {
      if (bullet.x > obs.x && bullet.x < obs.x + obs.width &&
          bullet.y > obs.y && bullet.y < obs.y + obs.height) {
        gameState.bullets.splice(i, 1);
        hitObstacle = true;
        break;
      }
    }
    if (hitObstacle) continue;

    // 玩家碰撞
    for (const playerId in gameState.players) {
      const pid = parseInt(playerId);
      if (pid !== bullet.playerId) {
        const target = gameState.players[playerId];
        if (target.health <= 0) continue;

        const dx = bullet.x - target.x;
        const dy = bullet.y - target.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < TANK_SIZE / 2 + BULLET_SIZE / 2) {
          target.health -= bullet.damage || 20;
          gameState.bullets.splice(i, 1);
          updateHealthUI();

          if (target.health <= 0) {
            gameState.gameOver = true;
            showGameOver(bullet.playerId);
          }
          break;
        }
      }
    }
  }
}

function applyLocalDamage(targetId, damage, attackerId) {
  if (gameState.gameOver) return;
  const target = gameState.players[targetId];
  if (!target || target.health <= 0) return;

  target.health -= damage;
  updateHealthUI();

  if (target.health <= 0) {
    gameState.gameOver = true;
    showGameOver(attackerId);
  }
}

// ==================== 更新激光 ====================
function updateLasers() {
  if (!gameState.lasers || gameState.lasers.length === 0) return;
  const now = Date.now();

  for (let i = gameState.lasers.length - 1; i >= 0; i--) {
    const laser = gameState.lasers[i];
    if (now - laser.startTime >= laser.duration) {
      gameState.lasers.splice(i, 1);
      continue;
    }

    for (const id in gameState.players) {
      const targetId = Number(id);
      if (targetId === laser.playerId) continue;

      const target = gameState.players[id];
      if (!target || target.health <= 0) continue;
      if (laser.hasHit && laser.hasHit[targetId]) continue;

      const dx = Math.cos(laser.angle);
      const dy = Math.sin(laser.angle);
      const px = target.x - laser.x;
      const py = target.y - laser.y;
      const projection = px * dx + py * dy;

      if (projection > 0) {
        const perpDist = Math.abs(px * dy - py * dx);
        if (perpDist < TANK_SIZE / 2) {
          if (!laser.hasHit) laser.hasHit = {};
          laser.hasHit[targetId] = true;
          applyLocalDamage(targetId, laser.damage || 80, laser.playerId);
        }
      }
    }
  }
}

// ==================== 更新火焰 ====================
function updateFlames() {
  if (!gameState.flames || gameState.flames.length === 0) return;
  const now = Date.now();

  for (let i = gameState.flames.length - 1; i >= 0; i--) {
    const flame = gameState.flames[i];
    if (now - flame.startTime >= flame.duration) {
      gameState.flames.splice(i, 1);
      continue;
    }

    const flameLength = TANK_SIZE * 3;
    const flameSpread = Math.PI / 6;

    for (const id in gameState.players) {
      const targetId = Number(id);
      if (targetId === flame.playerId) continue;

      const target = gameState.players[id];
      if (!target || target.health <= 0) continue;

      const px = target.x - flame.x;
      const py = target.y - flame.y;
      const dist = Math.sqrt(px * px + py * py);
      if (dist > flameLength + TANK_SIZE / 2) continue;

      const angleToPlayer = Math.atan2(py, px);
      let angleDiff = angleToPlayer - flame.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      if (Math.abs(angleDiff) >= flameSpread) continue;

      if (!flame.lastDamageTick) flame.lastDamageTick = {};
      const lastTick = flame.lastDamageTick[targetId] || 0;
      if (now - lastTick >= flame.tickInterval) {
        flame.lastDamageTick[targetId] = now;
        applyLocalDamage(targetId, flame.damagePerTick || 20, flame.playerId);
      }
    }
  }
}

// ==================== 重新开始本地游戏 ====================
export function restartLocalGame() {
  setColorSelectPhase(1);
  resetSelectedColors();
  setTankSelectPhase(0);
  resetSelectedTanks();
  showScreen("colorSelect");
  renderColorOptions(handleColorSelect);
}
