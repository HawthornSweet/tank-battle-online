import { TANK_SIZE, COLORS, TANK_TYPES, GAME_WIDTH, GAME_HEIGHT } from './constants.js';
import {
  gameState,
  keys,
  setGameMode,
  setWebSocket,
  ws,
} from './state.js';
import { checkTankCollision } from './collision.js';
import {
  showScreen,
  updateWaitingScreen,
  cacheElements,
  getElements,
} from './ui.js';
import { drawBackground, drawTank, drawBullets } from './renderer.js';
import { updateProfile } from './profile.js';
import { getPlayerProfile } from './profile.js';
import { joystickState, showVirtualControls, hideVirtualControls } from './virtual-joystick.js';

// ==================== 大厅常量（使用与单机模式相同尺寸） ====================
const LOBBY_WIDTH = GAME_WIDTH;
const LOBBY_HEIGHT = GAME_HEIGHT;
const COLLISION_DISTANCE = TANK_SIZE * 1.2;
const SCARECROW_SIZE = TANK_SIZE * 0.9;
const SCARECROW_HIT_FLASH_MS = 220;

function createScarecrow(state = {}) {
  return {
    x: LOBBY_WIDTH / 2,
    y: LOBBY_HEIGHT / 2,
    vx: 0,
    vy: 0,
    size: SCARECROW_SIZE,
    hitUntil: 0,
    baseColor: "#caa56a",
    outlineColor: "#8d6e3b",
    hitColor: "#e53935",
    hitOutlineColor: "#b71c1c",
    serverControlled: false,
    ...state,
  };
}

function syncScarecrowState(state) {
  if (!state) return;
  if (!lobbyState.scarecrow) {
    lobbyState.scarecrow = createScarecrow(state);
  } else {
    const scarecrow = lobbyState.scarecrow;
    scarecrow.x = state.x;
    scarecrow.y = state.y;
    if (typeof state.vx === "number") scarecrow.vx = state.vx;
    if (typeof state.vy === "number") scarecrow.vy = state.vy;
    if (typeof state.size === "number") scarecrow.size = state.size;
  }
  lobbyState.scarecrow.serverControlled = true;
}

// ==================== 大厅状态 ====================
function createLobbyState() {
  return {
    players: {},
    bullets: [],
    myOdId: null,
    myPlayer: null,
    lobbySize: { width: LOBBY_WIDTH, height: LOBBY_HEIGHT },
    scarecrow: null,
  };
}

let lobbyState = createLobbyState();

let selectedColor = COLORS[0];
let selectedTankType = TANK_TYPES[0];
let pendingInviteFrom = null;
let inviteCooldownTarget = null;
let inviteCooldownEnd = 0;
let collidingWithPlayer = null;

// ==================== Canvas（大厅用） ====================
let canvas = null;
let ctx = null;

// ==================== 启动大厅 ====================
export function startLobby() {
  setGameMode("lobby");
  shopLockUntilExit = false;
  
  canvas = document.getElementById("gameCanvas");
  ctx = canvas.getContext("2d");
  
  // 调整画布大小
  canvas.width = LOBBY_WIDTH;
  canvas.height = LOBBY_HEIGHT;
  
  showScreen("lobby");
  showVirtualControls();
  connectToLobby();
}

// ==================== 连接到大厅 ====================
function connectToLobby() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${protocol}//${location.host}`);
  setWebSocket(socket);

  socket.onopen = () => {
    socket.send(JSON.stringify({
      type: "joinLobby",
      color: selectedColor,
      tankType: selectedTankType,
    }));
  };

  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    handleLobbyMessage(message);
  };

  socket.onclose = () => {
    showScreen("menu");
  };
}

// ==================== 处理大厅消息 ====================
function handleLobbyMessage(message) {
  switch (message.type) {
    case "lobbyJoined":
      shopLockUntilExit = false;
      lobbyState.myOdId = message.odId;
      lobbyState.players = message.players;
      lobbyState.lobbySize = message.lobbySize;
      syncScarecrowState(message.scarecrow);
      lobbyState.myPlayer = {
        id: message.odId,
        x: message.x,
        y: message.y,
        angle: message.angle,
        color: selectedColor,
        tankType: selectedTankType,
      };
      lobbyState.players[message.odId] = lobbyState.myPlayer;
      lobbyGameLoop();
      break;

    case "returnedToLobby":
      shopLockUntilExit = false;
      lobbyState.myOdId = message.odId;
      lobbyState.players = message.players;
      lobbyState.lobbySize = message.lobbySize;
      syncScarecrowState(message.scarecrow);
      lobbyState.myPlayer = {
        id: message.odId,
        x: message.x,
        y: message.y,
        angle: message.angle,
        color: selectedColor,
        tankType: selectedTankType,
      };
      lobbyState.players[message.odId] = lobbyState.myPlayer;
      showScreen("lobby");
      canvas.width = LOBBY_WIDTH;
      canvas.height = LOBBY_HEIGHT;
      lobbyGameLoop();
      break;

    case "playerJoinedLobby":
      lobbyState.players[message.player.id] = message.player;
      break;

    case "playerLeftLobby":
      delete lobbyState.players[message.odId];
      break;

    case "lobbyPlayerMoved":
      if (lobbyState.players[message.odId]) {
        lobbyState.players[message.odId].x = message.x;
        lobbyState.players[message.odId].y = message.y;
        lobbyState.players[message.odId].angle = message.angle;
      }
      break;

    case "lobbyPlayerUpdated":
      if (lobbyState.players[message.odId]) {
        lobbyState.players[message.odId].color = message.color;
        lobbyState.players[message.odId].tankType = message.tankType;
      }
      break;

    case "lobbyBulletFired":
      lobbyState.bullets.push(message.bullet);
      break;

    case "lobbyScarecrowUpdate":
      syncScarecrowState(message.scarecrow);
      break;

    case "battleInvite":
      pendingInviteFrom = message.fromOdId;
      showInviteDialog(message.fromOdId, message.fromColor);
      break;

    case "inviteSent":
      showInviteWaiting();
      break;

    case "inviteRejected":
      hideInviteUI();
      inviteCooldownTarget = message.targetOdId;
      inviteCooldownEnd = Date.now() + 10000;
      showInviteRejected();
      break;

    case "inviteCooldown":
      showCooldownMessage(message.remainingSeconds);
      break;

    case "inviteAccepted":
      // 进入对战选择阶段
      showBattleSetup(message.opponentOdId, message.opponentColor);
      break;

    case "battleStart":
      // 进入对战
      handleBattleStart(message);
      break;

    case "redirectToLobby":
      startLobby();
      break;
  }
}

// ==================== 大厅游戏循环 ====================
let lobbyAnimationId = null;

function lobbyGameLoop() {
  lobbyUpdate();
  lobbyDraw();
  lobbyAnimationId = requestAnimationFrame(lobbyGameLoop);
}

export function stopLobbyLoop() {
  if (lobbyAnimationId) {
    cancelAnimationFrame(lobbyAnimationId);
    lobbyAnimationId = null;
  }
}

// ==================== 离开大厅 ====================
export function leaveLobby() {
  stopLobbyLoop();
  hideVirtualControls();
  
  // 通知服务器离开大厅
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'leaveLobby' }));
    ws.close();
  }
  setWebSocket(null);
  
  // 重置大厅状态
  lobbyState = createLobbyState();
}

// ==================== 大厅更新逻辑 ====================
function lobbyUpdate() {
  if (!lobbyState.myPlayer || !ws) return;

  const player = lobbyState.myPlayer;
  const playerKeys = keys.p1;
  let moved = false;
  let newX = player.x;
  let newY = player.y;
  const speed = 3;

  // 虚拟摇杆直接方向控制（优先于键盘）
  if (joystickState.active) {
    // 直接设置坦克朝向为摇杆方向
    player.angle = joystickState.angle;
    // 按摇杆幅度移动
    const joystickSpeed = speed * joystickState.magnitude;
    newX += Math.cos(joystickState.angle) * joystickSpeed;
    newY += Math.sin(joystickState.angle) * joystickSpeed;
    moved = true;
  } else {
    // 键盘控制（原有逻辑）
    // 旋转
    if (playerKeys.left) {
      player.angle -= 0.05;
      moved = true;
    }
    if (playerKeys.right) {
      player.angle += 0.05;
      moved = true;
    }

    // 移动
    if (playerKeys.up) {
      newX += Math.cos(player.angle) * speed;
      newY += Math.sin(player.angle) * speed;
      moved = true;
    }
    if (playerKeys.down) {
      newX -= Math.cos(player.angle) * speed;
      newY -= Math.sin(player.angle) * speed;
      moved = true;
    }
  }

  // 边界检查
  newX = Math.max(TANK_SIZE / 2, Math.min(LOBBY_WIDTH - TANK_SIZE / 2, newX));
  newY = Math.max(TANK_SIZE / 2, Math.min(LOBBY_HEIGHT - TANK_SIZE / 2, newY));

  player.x = newX;
  player.y = newY;

  if (moved && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: "lobbyMove",
      x: player.x,
      y: player.y,
      angle: player.angle,
    }));
  }

  // 射击（大厅无伤害）
  if (playerKeys.shoot && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: "lobbyShoot" }));
    playerKeys.shoot = false; // 防止连发
  }

  // 检测与其他玩家碰撞
  checkPlayerCollisions();
  
  // 检测商人碰撞
  checkMerchantCollision();

  // 更新练习稻草人
  updateScarecrow();

  // 更新子弹
  updateLobbyBullets();
}

// ==================== 检测玩家碰撞 ====================
function checkPlayerCollisions() {
  if (!lobbyState.myPlayer) return;

  const myPlayer = lobbyState.myPlayer;
  let foundCollision = null;

  for (const id in lobbyState.players) {
    if (parseInt(id) === lobbyState.myOdId) continue;

    const other = lobbyState.players[id];
    const dx = myPlayer.x - other.x;
    const dy = myPlayer.y - other.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < COLLISION_DISTANCE) {
      foundCollision = parseInt(id);
      break;
    }
  }

  if (foundCollision !== collidingWithPlayer) {
    collidingWithPlayer = foundCollision;
    if (foundCollision) {
      showInviteButton(foundCollision);
    } else {
      hideInviteButton();
    }
  }
}

// ==================== 更新稻草人 ====================
function updateScarecrow() {
  const scarecrow = lobbyState.scarecrow;
  if (!scarecrow || scarecrow.serverControlled) return;

  scarecrow.x += scarecrow.vx;
  scarecrow.y += scarecrow.vy;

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

// ==================== 更新大厅子弹 ====================
function updateLobbyBullets() {
  const scarecrow = lobbyState.scarecrow;
  const hitRadius = scarecrow ? scarecrow.size * 0.45 : 0;
  const hitRadiusSq = hitRadius * hitRadius;
  const now = Date.now();

  for (let i = lobbyState.bullets.length - 1; i >= 0; i--) {
    const bullet = lobbyState.bullets[i];
    bullet.x += Math.cos(bullet.angle) * bullet.speed;
    bullet.y += Math.sin(bullet.angle) * bullet.speed;

    let shouldRemove = false;

    if (scarecrow && bullet.odId === lobbyState.myOdId) {
      const dx = bullet.x - scarecrow.x;
      const dy = bullet.y - scarecrow.y;
      if (dx * dx + dy * dy <= hitRadiusSq) {
        scarecrow.hitUntil = now + SCARECROW_HIT_FLASH_MS;
        shouldRemove = true;
      }
    }

    if (shouldRemove || bullet.x < 0 || bullet.x > LOBBY_WIDTH ||
        bullet.y < 0 || bullet.y > LOBBY_HEIGHT) {
      lobbyState.bullets.splice(i, 1);
    }
  }
}

// ==================== 大厅绘制 ====================
function lobbyDraw() {
  if (!ctx) return;

  // 背景（与单机模式相同亮度）
  ctx.fillStyle = "#2d2d44";
  ctx.fillRect(0, 0, LOBBY_WIDTH, LOBBY_HEIGHT);

  // 网格（与单机模式相同亮度）
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  for (let x = 0; x < LOBBY_WIDTH; x += 50) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, LOBBY_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y < LOBBY_HEIGHT; y += 50) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(LOBBY_WIDTH, y);
    ctx.stroke();
  }

  // 大厅标题
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.font = "bold 48px Arial";
  ctx.textAlign = "center";
  ctx.fillText("大 厅", LOBBY_WIDTH / 2, 60);

  // 练习稻草人
  drawScarecrow();
  
  // 商人 (绘制在稻草人之后，玩家之前)
  drawMerchant();

  // 子弹
  for (const bullet of lobbyState.bullets) {
    ctx.save();
    ctx.translate(bullet.x, bullet.y);
    ctx.fillStyle = "rgba(255, 200, 50, 0.6)";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  
  // ... (玩家绘制)
  for (const id in lobbyState.players) {
    const player = lobbyState.players[id];
    drawLobbyTank(player, parseInt(id) === lobbyState.myOdId);
  }

  // 玩家数量
  const playerCount = Object.keys(lobbyState.players).length;
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.font = "16px Arial";
  ctx.textAlign = "left";
  ctx.fillText(`在线玩家: ${playerCount}`, 20, 30);

  // 显示大厅数据 (左上角)
  if (window.getPlayerProfile) {
    // 动态import防止循环依赖初始化问题，或者直接用 window 挂载的
    // 由于我们在 main.js 也没挂载 getPlayerProfile，最好是import
    // 但是这里是 draw loop，import() 可能会太慢闪烁
    // 最好在文件头部 import { getPlayerProfile } from './profile.js';
    // 但 renderer/lobby 可能是 circular dep.
    // 让我们尝试从 profile.js 导入
  }
  
  // 简易版：假设 profile已导入
  const profile = getPlayerProfile();
  if (profile) {
    const startY = 60;
    const lineHeight = 25;
    ctx.fillStyle = "#ffcc00";
    ctx.font = "bold 16px Arial";
    ctx.fillText(`金币: ${profile.coins || 0}`, 20, startY);
    
    ctx.fillStyle = "#fff";
    ctx.fillText(`击杀: ${profile.kills || 0}`, 20, startY + lineHeight);
    
    ctx.fillStyle = "#4CAF50";
    ctx.fillText(`医疗包: ${profile.inventory?.medkit || 0}`, 20, startY + lineHeight * 2);
    
    ctx.fillStyle = "#2196F3";
    ctx.fillText(`超级医疗包: ${profile.inventory?.super_medkit || 0}`, 20, startY + lineHeight * 3);
  }
}

// ==================== 商人相关 ====================
const MERCHANT = {
  x: LOBBY_WIDTH / 2,
  y: LOBBY_HEIGHT / 2 - 100, // 稍微偏上，避开出生点
  size: 50,
  color: '#FFD700', // 金色
  interactionRadius: 60
};

let shopLockUntilExit = false;

function drawMerchant() {
  ctx.save();
  ctx.translate(MERCHANT.x, MERCHANT.y);
  
  // 身体
  ctx.fillStyle = MERCHANT.color;
  ctx.beginPath();
  ctx.arc(0, 0, MERCHANT.size / 2, 0, Math.PI * 2);
  ctx.fill();
  
  // 标识 "?"
  ctx.fillStyle = "#000";
  ctx.font = "bold 30px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 0, 0);
  
  // 名字
  ctx.fillStyle = "#FFF";
  ctx.font = "14px Arial";
  ctx.fillText("商人", 0, -MERCHANT.size / 2 - 10);
  
  ctx.restore();
}

function checkMerchantCollision() {
  if (!lobbyState.myPlayer) return;
  
  const player = lobbyState.myPlayer;
  const dx = player.x - MERCHANT.x;
  const dy = player.y - MERCHANT.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const inRange = dist < MERCHANT.interactionRadius;

  if (!inRange) {
    if (shopLockUntilExit) {
      console.log('[DEBUG] Player left merchant range, unlocking shop');
    }
    shopLockUntilExit = false;
    return;
  }

  if (shopLockUntilExit) return;

  console.log('[DEBUG] Merchant collision detected, opening shop UI');
  openShopUI();
  shopLockUntilExit = true;
}

function openShopUI() {
  const shop = document.getElementById('shopScreen');
  if (shop && shop.style.display === 'none') {
    // 更新拥有的数量
    if (window.getPlayerProfile) { 
      // Need to import checking logic or expose profile. 
      // Ideally profile UI updates automatically.
      // But we can rely on `main.js` `buyItem` logic to get current profile if we expose `getPlayerProfile` globally or similar.
      // Actually main.js spends, but `profile.js` holds state.
      // Let's just open for now, the purchase function handles logic.
      // We can update counts if we have access.
      const profile = import('./profile.js').then(m => {
        const p = m.getPlayerProfile();
        if (p && p.inventory) {
          document.getElementById('owned-medkit').textContent = p.inventory.medkit || 0;
          document.getElementById('owned-super_medkit').textContent = p.inventory.super_medkit || 0;
        }
      });
    }
    shop.style.display = 'block';
    console.log('[DEBUG] Shop UI displayed');
  }
}

export function closeShopUI() {
  console.log('[DEBUG] closeShopUI executing');
  const shop = document.getElementById('shopScreen');
  if (shop) {
    shop.style.display = 'none';
    console.log('[DEBUG] Shop UI hidden');
  } else {
    console.error('[DEBUG] Shop screen element not found!');
  }
  shopLockUntilExit = true; // Wait for player to leave range
}

// ==================== 绘制稻草人 ====================
function drawScarecrow() {
  const scarecrow = lobbyState.scarecrow;
  if (!scarecrow) return;

  const isHit = Date.now() < scarecrow.hitUntil;
  const bodyColor = isHit ? scarecrow.hitColor : scarecrow.baseColor;
  const outlineColor = isHit ? scarecrow.hitOutlineColor : scarecrow.outlineColor;
  const size = scarecrow.size;
  const half = size / 2;

  ctx.save();
  ctx.translate(scarecrow.x, scarecrow.y);

  // 支撑杆
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -half * 0.1);
  ctx.lineTo(0, half + 14);
  ctx.stroke();

  // 手臂
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-half, -half * 0.15);
  ctx.lineTo(half, -half * 0.15);
  ctx.stroke();

  // 身体
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, half * 0.15, half * 0.9, half * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 头部
  ctx.beginPath();
  ctx.arc(0, -half * 0.7, half * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 草束细节
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-half * 0.6, half * 0.5);
  ctx.lineTo(-half * 0.9, half * 0.7);
  ctx.moveTo(half * 0.6, half * 0.5);
  ctx.lineTo(half * 0.9, half * 0.7);
  ctx.stroke();

  ctx.restore();
}

// ==================== 绘制大厅坦克 ====================
// ==================== 绘制大厅坦克 ====================
function drawLobbyTank(player, isMe) {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  const color = player.color?.primary || "#4CAF50";
  const lightColor = player.color?.light || "#8BC34A";
  const darkColor = player.color?.dark || "#388E3C";
  const tankTypeId = player.tankType?.id || "assault";

  // 根据坦克类型绘制不同形状
  switch (tankTypeId) {
    case "assault":
      drawAssaultTankBody(color, darkColor);
      break;
    case "sniper":
      drawSniperTankBody(color, darkColor, lightColor);
      break;
    case "heavy":
      drawHeavyTankBody(color, darkColor);
      break;
    case "light":
      drawLightTankBody(color, darkColor, lightColor);
      break;
    case "laser":
      drawLaserTankBody(color, darkColor, lightColor);
      break;
    case "flamethrower":
      drawFlamethrowerTankBody(color, darkColor);
      break;
    case "ice":
      drawIceTankBody(color, darkColor, lightColor);
      break;
    default:
      drawAssaultTankBody(color, darkColor);
  }

  ctx.restore();

  // 名称标签
  ctx.fillStyle = isMe ? "#ffcc00" : "#fff";
  ctx.font = isMe ? "bold 14px Arial" : "12px Arial";
  ctx.textAlign = "center";
  ctx.fillText(isMe ? "我" : `玩家${player.id}`, player.x, player.y - TANK_SIZE / 2 - 10);
}

// ==================== 坦克形状绘制函数 (与 renderer.js 保持一致) ====================
function drawAssaultTankBody(color, darkColor) {
  ctx.fillStyle = color;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 3, TANK_SIZE, (TANK_SIZE * 2) / 3);
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 2.5, TANK_SIZE, TANK_SIZE / 6);
  ctx.fillRect(-TANK_SIZE / 2, TANK_SIZE / 3.5, TANK_SIZE, TANK_SIZE / 6);
  ctx.beginPath();
  ctx.arc(0, 0, TANK_SIZE / 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(0, -TANK_SIZE / 10, TANK_SIZE / 2 + 5, TANK_SIZE / 5);
}

function drawSniperTankBody(color, darkColor, lightColor) {
  ctx.fillStyle = color;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 4, TANK_SIZE * 0.9, TANK_SIZE / 2);
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 3, TANK_SIZE * 0.9, TANK_SIZE / 8);
  ctx.fillRect(-TANK_SIZE / 2, TANK_SIZE / 5, TANK_SIZE * 0.9, TANK_SIZE / 8);
  ctx.beginPath();
  ctx.arc(-TANK_SIZE / 8, 0, TANK_SIZE / 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-TANK_SIZE / 8, -TANK_SIZE / 14, TANK_SIZE * 0.75, TANK_SIZE / 7);
  ctx.fillStyle = lightColor;
  ctx.beginPath();
  ctx.arc(-TANK_SIZE / 8, 0, TANK_SIZE / 10, 0, Math.PI * 2);
  ctx.fill();
}

function drawHeavyTankBody(color, darkColor) {
  ctx.fillStyle = color;
  ctx.fillRect(-TANK_SIZE / 2 - 3, -TANK_SIZE / 2.5, TANK_SIZE + 6, TANK_SIZE / 1.3);
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2 - 3, -TANK_SIZE / 2, TANK_SIZE + 6, TANK_SIZE / 5);
  ctx.fillRect(-TANK_SIZE / 2 - 3, TANK_SIZE / 3, TANK_SIZE + 6, TANK_SIZE / 5);
  ctx.strokeStyle = darkColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(-TANK_SIZE / 2 - 3, -TANK_SIZE / 2.5, TANK_SIZE + 6, TANK_SIZE / 1.3);
  ctx.beginPath();
  ctx.arc(0, 0, TANK_SIZE / 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(0, -TANK_SIZE / 7, TANK_SIZE / 2 + 3, TANK_SIZE / 3.5);
}

function drawLightTankBody(color, darkColor, lightColor) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 2, -TANK_SIZE / 4);
  ctx.lineTo(TANK_SIZE / 2 + 5, -TANK_SIZE / 5);
  ctx.lineTo(TANK_SIZE / 2 + 5, TANK_SIZE / 5);
  ctx.lineTo(-TANK_SIZE / 2, TANK_SIZE / 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2.5, -TANK_SIZE / 3, TANK_SIZE * 0.7, TANK_SIZE / 7);
  ctx.fillRect(-TANK_SIZE / 2.5, TANK_SIZE / 5, TANK_SIZE * 0.7, TANK_SIZE / 7);
  ctx.beginPath();
  ctx.arc(TANK_SIZE / 6, 0, TANK_SIZE / 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(TANK_SIZE / 6, -TANK_SIZE / 16, TANK_SIZE / 3, TANK_SIZE / 8);
  ctx.strokeStyle = lightColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 3, 0);
  ctx.lineTo(-TANK_SIZE / 6, 0);
  ctx.stroke();
}

function drawLaserTankBody(color, darkColor, lightColor) {
  // 坦克身体 - 棱角分明的科技风格
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 2, -TANK_SIZE / 4);
  ctx.lineTo(-TANK_SIZE / 4, -TANK_SIZE / 3);
  ctx.lineTo(TANK_SIZE / 3, -TANK_SIZE / 3);
  ctx.lineTo(TANK_SIZE / 2, -TANK_SIZE / 5);
  ctx.lineTo(TANK_SIZE / 2, TANK_SIZE / 5);
  ctx.lineTo(TANK_SIZE / 3, TANK_SIZE / 3);
  ctx.lineTo(-TANK_SIZE / 4, TANK_SIZE / 3);
  ctx.lineTo(-TANK_SIZE / 2, TANK_SIZE / 4);
  ctx.closePath();
  ctx.fill();

  // 履带 - 科技感
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 2.2, TANK_SIZE * 0.85, TANK_SIZE / 7);
  ctx.fillRect(-TANK_SIZE / 2, TANK_SIZE / 3.2, TANK_SIZE * 0.85, TANK_SIZE / 7);

  // 能量核心炮塔
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.arc(0, 0, TANK_SIZE / 3.5, 0, Math.PI * 2);
  ctx.fill();
  
  // 能量核心发光效果
  const coreGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, TANK_SIZE / 4);
  coreGradient.addColorStop(0, "#00ffff");
  coreGradient.addColorStop(0.5, "#0088ff");
  coreGradient.addColorStop(1, "transparent");
  ctx.fillStyle = coreGradient;
  ctx.beginPath();
  ctx.arc(0, 0, TANK_SIZE / 4, 0, Math.PI * 2);
  ctx.fill();

  // 激光发射管 - 细长发光
  ctx.fillStyle = "#333";
  ctx.fillRect(0, -TANK_SIZE / 20, TANK_SIZE * 0.7, TANK_SIZE / 10);
  
  // 激光管发光效果
  ctx.strokeStyle = "#00ffff";
  ctx.lineWidth = 2;
  ctx.shadowColor = "#00ffff";
  ctx.shadowBlur = 8;
  ctx.strokeRect(0, -TANK_SIZE / 20, TANK_SIZE * 0.7, TANK_SIZE / 10);
  ctx.shadowBlur = 0;

  // 激光管尖端
  ctx.fillStyle = "#00ffff";
  ctx.beginPath();
  ctx.arc(TANK_SIZE * 0.7, 0, TANK_SIZE / 12, 0, Math.PI * 2);
  ctx.fill();
}

function drawFlamethrowerTankBody(color, darkColor) {
  // 坦克身体 - 厚重方正
  ctx.fillStyle = color;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 2.8, TANK_SIZE * 0.9, TANK_SIZE / 1.4);

  // 履带 - 厚重
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 2.2, TANK_SIZE * 0.9, TANK_SIZE / 5);
  ctx.fillRect(-TANK_SIZE / 2, TANK_SIZE / 3.5, TANK_SIZE * 0.9, TANK_SIZE / 5);

  // 燃料罐装饰 (背部)
  ctx.fillStyle = "#8B4513";
  ctx.beginPath();
  ctx.ellipse(-TANK_SIZE / 3, -TANK_SIZE / 6, TANK_SIZE / 8, TANK_SIZE / 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-TANK_SIZE / 3, TANK_SIZE / 6, TANK_SIZE / 8, TANK_SIZE / 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 炮塔 - 扁平
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.ellipse(TANK_SIZE / 8, 0, TANK_SIZE / 3, TANK_SIZE / 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 喷火嘴 - 宽大锥形
  ctx.fillStyle = "#444";
  ctx.beginPath();
  ctx.moveTo(TANK_SIZE / 8, -TANK_SIZE / 6);
  ctx.lineTo(TANK_SIZE * 0.7, -TANK_SIZE / 4);
  ctx.lineTo(TANK_SIZE * 0.7, TANK_SIZE / 4);
  ctx.lineTo(TANK_SIZE / 8, TANK_SIZE / 6);
  ctx.closePath();
  ctx.fill();

  // 喷火嘴边缘发热效果
  ctx.strokeStyle = "#ff4400";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(TANK_SIZE * 0.7, -TANK_SIZE / 4);
  ctx.lineTo(TANK_SIZE * 0.7, TANK_SIZE / 4);
  ctx.stroke();

  // 喷嘴内部火焰预备光
  const flameGlow = ctx.createRadialGradient(TANK_SIZE * 0.65, 0, 0, TANK_SIZE * 0.65, 0, TANK_SIZE / 5);
  flameGlow.addColorStop(0, "rgba(255, 100, 0, 0.6)");
  flameGlow.addColorStop(1, "transparent");
  ctx.fillStyle = flameGlow;
  ctx.beginPath();
  ctx.arc(TANK_SIZE * 0.65, 0, TANK_SIZE / 5, 0, Math.PI * 2);
  ctx.fill();
}

// ==================== 寒冰坦克 (冰晶风格) ====================
function drawIceTankBody(color, darkColor, lightColor) {
  // 坦克身体 - 六边形冰晶风格
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 2, 0);
  ctx.lineTo(-TANK_SIZE / 3, -TANK_SIZE / 3);
  ctx.lineTo(TANK_SIZE / 4, -TANK_SIZE / 3);
  ctx.lineTo(TANK_SIZE / 2, 0);
  ctx.lineTo(TANK_SIZE / 4, TANK_SIZE / 3);
  ctx.lineTo(-TANK_SIZE / 3, TANK_SIZE / 3);
  ctx.closePath();
  ctx.fill();

  // 冰晶纹理
  ctx.strokeStyle = lightColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 4, -TANK_SIZE / 5);
  ctx.lineTo(0, 0);
  ctx.lineTo(-TANK_SIZE / 4, TANK_SIZE / 5);
  ctx.moveTo(TANK_SIZE / 8, -TANK_SIZE / 4);
  ctx.lineTo(0, 0);
  ctx.lineTo(TANK_SIZE / 8, TANK_SIZE / 4);
  ctx.stroke();

  // 履带 - 带冰霜纹理
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2.2, -TANK_SIZE / 2, TANK_SIZE * 0.85, TANK_SIZE / 6);
  ctx.fillRect(-TANK_SIZE / 2.2, TANK_SIZE / 3, TANK_SIZE * 0.85, TANK_SIZE / 6);

  // 冰晶炮塔
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.arc(0, 0, TANK_SIZE / 3.5, 0, Math.PI * 2);
  ctx.fill();
  
  // 炮塔冰晶核心发光
  const iceGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, TANK_SIZE / 4);
  iceGlow.addColorStop(0, "#aaffff");
  iceGlow.addColorStop(0.5, "#66ddff");
  iceGlow.addColorStop(1, "transparent");
  ctx.fillStyle = iceGlow;
  ctx.beginPath();
  ctx.arc(0, 0, TANK_SIZE / 4, 0, Math.PI * 2);
  ctx.fill();

  // 冰晶炮管 - 尖锐冰锥形
  ctx.fillStyle = "#88ccff";
  ctx.beginPath();
  ctx.moveTo(TANK_SIZE / 6, -TANK_SIZE / 10);
  ctx.lineTo(TANK_SIZE * 0.75, 0);
  ctx.lineTo(TANK_SIZE / 6, TANK_SIZE / 10);
  ctx.closePath();
  ctx.fill();

  // 炮管冰霜边缘
  ctx.strokeStyle = "#aaffff";
  ctx.lineWidth = 2;
  ctx.shadowColor = "#00ffff";
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(TANK_SIZE / 6, -TANK_SIZE / 10);
  ctx.lineTo(TANK_SIZE * 0.75, 0);
  ctx.lineTo(TANK_SIZE / 6, TANK_SIZE / 10);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 冰晶装饰 - 小冰刺
  ctx.fillStyle = "#bbddff";
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 2.5, -TANK_SIZE / 4);
  ctx.lineTo(-TANK_SIZE / 1.8, -TANK_SIZE / 3);
  ctx.lineTo(-TANK_SIZE / 2.5, -TANK_SIZE / 5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 2.5, TANK_SIZE / 4);
  ctx.lineTo(-TANK_SIZE / 1.8, TANK_SIZE / 3);
  ctx.lineTo(-TANK_SIZE / 2.5, TANK_SIZE / 5);
  ctx.closePath();
  ctx.fill();
}

// ==================== UI 函数 ====================
function showInviteButton(targetId) {
  // 检查冷却
  if (inviteCooldownTarget === targetId && Date.now() < inviteCooldownEnd) {
    return;
  }
  
  let btn = document.getElementById("inviteBtn");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "inviteBtn";
    btn.className = "btn";
    btn.textContent = "邀请对战";
    btn.style.position = "fixed";
    btn.style.bottom = "100px";
    btn.style.left = "50%";
    btn.style.transform = "translateX(-50%)";
    btn.style.zIndex = "100";
    document.body.appendChild(btn);
    
    // 绑定点击事件
    btn.onclick = () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        // 发送邀请
        ws.send(JSON.stringify({
          type: "inviteBattle",
          targetOdId: targetId,
        }));
      }
    };
  }
  
  if (btn.style.display !== "block") {
    btn.style.display = "block";
    btn.textContent = `邀请玩家 ${targetId} 对战`;
  }
}



function hideInviteButton() {
  const btn = document.getElementById("inviteBtn");
  if (btn) btn.style.display = "none";
}

function showInviteDialog(fromId, fromColor) {
  let dialog = document.getElementById("inviteDialog");
  if (!dialog) {
    dialog = document.createElement("div");
    dialog.id = "inviteDialog";
    dialog.style.cssText = `
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      background: rgba(0,0,0,0.9); padding: 30px; border-radius: 15px;
      text-align: center; z-index: 200; border: 2px solid #4CAF50;
    `;
    document.body.appendChild(dialog);
  }
  
  dialog.innerHTML = `
    <h3 style="color: ${fromColor?.primary || '#fff'}; margin-bottom: 20px;">玩家${fromId} 邀请你对战</h3>
    <button class="btn" id="acceptInvite" style="margin: 5px;">接受</button>
    <button class="btn btn-secondary" id="rejectInvite" style="margin: 5px;">拒绝</button>
  `;
  dialog.style.display = "block";

  document.getElementById("acceptInvite").onclick = () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "respondInvite", fromOdId: fromId, accepted: true }));
    }
    dialog.style.display = "none";
  };

  document.getElementById("rejectInvite").onclick = () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "respondInvite", fromOdId: fromId, accepted: false }));
    }
    dialog.style.display = "none";
    pendingInviteFrom = null;
  };
}

function showInviteWaiting() {
  let msg = document.getElementById("inviteMsg");
  if (!msg) {
    msg = document.createElement("div");
    msg.id = "inviteMsg";
    msg.style.cssText = `
      position: fixed; bottom: 150px; left: 50%; transform: translateX(-50%);
      background: rgba(0,0,0,0.8); padding: 15px 25px; border-radius: 10px;
      color: #ffcc00; z-index: 100;
    `;
    document.body.appendChild(msg);
  }
  msg.textContent = "等待对方响应...";
  msg.style.display = "block";
  hideInviteButton();
}

function showInviteRejected() {
  const msg = document.getElementById("inviteMsg");
  if (msg) {
    msg.textContent = "对方已拒绝邀请，请等待邀请";
    msg.style.color = "#f44336";
    setTimeout(() => {
      msg.style.display = "none";
      msg.style.color = "#ffcc00";
    }, 3000);
  }
}

function showCooldownMessage(seconds) {
  const msg = document.getElementById("inviteMsg");
  if (msg) {
    msg.textContent = `邀请冷却中，还需等待 ${seconds} 秒`;
    msg.style.display = "block";
    setTimeout(() => msg.style.display = "none", 2000);
  }
}

function hideInviteUI() {
  hideInviteButton();
  const msg = document.getElementById("inviteMsg");
  if (msg) msg.style.display = "none";
  const dialog = document.getElementById("inviteDialog");
  if (dialog) dialog.style.display = "none";
}

function showBattleSetup(opponentId, opponentColor) {
  stopLobbyLoop();
  hideInviteUI();
  
  // 简化：直接使用当前选择进入对战
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: "startBattle",
      color: selectedColor,
      tankType: selectedTankType,
    }));
  }
}

function handleBattleStart(message) {
  stopLobbyLoop();
  hideInviteUI();
  
  // 切换到对战模式
  setGameMode("online");
  
  // 恢复画布大小
  canvas.width = 1200;
  canvas.height = 800;
  
  // 导入并启动对战
  import('./game-online.js').then(module => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      module.initBattleFromLobby(ws, message);
    }
  });
}

// ==================== 更换坦克配置 ====================
export function updateTankConfig(color, tankType) {
  if (color) selectedColor = color;
  if (tankType) selectedTankType = tankType;
  
  if (lobbyState.myPlayer) {
    if (color) lobbyState.myPlayer.color = color;
    if (tankType) lobbyState.myPlayer.tankType = tankType;
  }
  
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: "updateTank",
      color: selectedColor,
      tankType: selectedTankType,
    }));
  }

  if (color || tankType) {
    const patch = {};
    if (color) patch.color = selectedColor;
    if (tankType) patch.tankType = selectedTankType;
    updateProfile(patch);
  }
}

export function setLobbyDefaults(color, tankType) {
  if (color) selectedColor = color;
  if (tankType) selectedTankType = tankType;

  if (lobbyState.myPlayer) {
    if (color) lobbyState.myPlayer.color = color;
    if (tankType) lobbyState.myPlayer.tankType = tankType;
  }
}

// ==================== 获取大厅状态 ====================
export function getLobbyState() {
  return lobbyState;
}

export { selectedColor, selectedTankType };
