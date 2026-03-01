import { GAME_WIDTH, GAME_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT, TANK_SIZE, BULLET_SIZE } from './constants.js';
import { gameState, ctx, myPlayerId, gameMode } from './state.js';

// ==================== 绘制背景 ====================
export function drawBackground(width = GAME_WIDTH, height = GAME_HEIGHT) {
  ctx.fillStyle = "#2d2d44";
  // 如果有相机平移，这里的 (0,0) 是世界坐标原点
  ctx.fillRect(0, 0, width, height);

  // 绘制网格
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  
  ctx.beginPath();
  for (let x = 0; x <= width; x += 50) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = 0; y <= height; y += 50) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
  
  // 绘制世界边界
  ctx.strokeStyle = "rgba(255, 0, 0, 0.5)";
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, width, height);
}
//... (skip middle parts, they are fine)

// ==================== 完整绘制帧 ====================
export function draw() {
  const { x: camX, y: camY } = getCameraOffset();
  
  // 确定当前使用的世界尺寸
  const currentWorldWidth = (gameMode === 'local') ? GAME_WIDTH : WORLD_WIDTH;
  const currentWorldHeight = (gameMode === 'local') ? GAME_HEIGHT : WORLD_HEIGHT;

  ctx.save();
  ctx.translate(-camX, -camY);

  drawBackground(currentWorldWidth, currentWorldHeight);
  drawObstacles();
  drawBullets();
  drawLasers();
  drawFlames();
  drawPlayers();
  
  ctx.restore();
}

// ==================== 相机逻辑 ====================
export function getCameraOffset() {
  let camX = 0;
  let camY = 0;
  
  const currentWorldWidth = (gameMode === 'local') ? GAME_WIDTH : WORLD_WIDTH;
  const currentWorldHeight = (gameMode === 'local') ? GAME_HEIGHT : WORLD_HEIGHT;

  if (gameMode !== 'local' && myPlayerId && gameState.players[myPlayerId]) {
    const player = gameState.players[myPlayerId];
    // 让玩家位于屏幕中心
    camX = player.x - GAME_WIDTH / 2;
    camY = player.y - GAME_HEIGHT / 2;
    
    // 限制相机不超出世界边界
    camX = Math.max(0, Math.min(camX, currentWorldWidth - GAME_WIDTH));
    camY = Math.max(0, Math.min(camY, currentWorldHeight - GAME_HEIGHT));
  }
  return { x: camX, y: camY };
}

// ==================== 绘制障碍物 ====================
export function drawObstacles(obstacles = null) {
  const obs = obstacles || gameState.obstacles;
  ctx.fillStyle = "#5d5d7a";
  ctx.strokeStyle = "#7d7d9a";
  ctx.lineWidth = 2;
  for (const ob of obs) {
    ctx.fillRect(ob.x, ob.y, ob.width, ob.height);
    ctx.strokeRect(ob.x, ob.y, ob.width, ob.height);
  }
}


// ==================== 绘制子弹 ====================
export function drawBullets(bullets = null) {
  const bulletList = bullets || gameState.bullets;
  for (const bullet of bulletList) {
    ctx.save();
    ctx.translate(bullet.x, bullet.y);
    ctx.rotate(bullet.angle);

    // 子弹光晕
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, BULLET_SIZE * 2);
    gradient.addColorStop(0, "rgba(255, 200, 50, 0.8)");
    gradient.addColorStop(1, "rgba(255, 100, 0, 0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, BULLET_SIZE * 2, 0, Math.PI * 2);
    ctx.fill();

    // 子弹本体
    ctx.fillStyle = "#ffcc00";
    ctx.beginPath();
    ctx.ellipse(0, 0, BULLET_SIZE, BULLET_SIZE / 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

// ==================== 绘制坦克 ====================
export function drawTank(player, id) {
  if (!player || player.health <= 0) return;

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
      drawAssaultTank(color, darkColor);
      break;
    case "sniper":
      drawSniperTank(color, darkColor, lightColor);
      break;
    case "heavy":
      drawHeavyTank(color, darkColor);
      break;
    case "light":
      drawLightTank(color, darkColor, lightColor);
      break;
    case "laser":
      drawLaserTank(color, darkColor, lightColor);
      break;
    case "flamethrower":
      drawFlamethrowerTank(color, darkColor);
      break;
    case "ice":
      drawIceTank(color, darkColor, lightColor);
      break;
    default:
      drawAssaultTank(color, darkColor);
  }

  // 玩家标记
  ctx.fillStyle = "#fff";
  ctx.font = "bold 14px Arial";
  ctx.textAlign = "center";
  ctx.fillText(id, 0, 5);

  ctx.restore();

  // 绘制血条
  drawHealthBar(player, color);
}

// ==================== 突击型坦克 (标准形态) ====================
function drawAssaultTank(color, darkColor) {
  // 坦克身体 - 标准矩形
  ctx.fillStyle = color;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 3, TANK_SIZE, (TANK_SIZE * 2) / 3);

  // 履带
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 2.5, TANK_SIZE, TANK_SIZE / 6);
  ctx.fillRect(-TANK_SIZE / 2, TANK_SIZE / 3.5, TANK_SIZE, TANK_SIZE / 6);

  // 炮塔
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.arc(0, 0, TANK_SIZE / 3, 0, Math.PI * 2);
  ctx.fill();

  // 炮管
  ctx.fillStyle = darkColor;
  ctx.fillRect(0, -TANK_SIZE / 10, TANK_SIZE / 2 + 5, TANK_SIZE / 5);
}

// ==================== 狙击型坦克 (细长炮管, 小车身) ====================
function drawSniperTank(color, darkColor, lightColor) {
  // 坦克身体 - 较窄
  ctx.fillStyle = color;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 4, TANK_SIZE * 0.9, TANK_SIZE / 2);

  // 履带 - 细长
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2, -TANK_SIZE / 3, TANK_SIZE * 0.9, TANK_SIZE / 8);
  ctx.fillRect(-TANK_SIZE / 2, TANK_SIZE / 5, TANK_SIZE * 0.9, TANK_SIZE / 8);

  // 炮塔 - 较小
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.arc(-TANK_SIZE / 8, 0, TANK_SIZE / 4, 0, Math.PI * 2);
  ctx.fill();

  // 炮管 - 更长
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 8, -TANK_SIZE / 14, TANK_SIZE * 0.75, TANK_SIZE / 7);

  // 瞄准镜装饰
  ctx.fillStyle = lightColor;
  ctx.beginPath();
  ctx.arc(-TANK_SIZE / 8, 0, TANK_SIZE / 10, 0, Math.PI * 2);
  ctx.fill();
}

// ==================== 重型坦克 (宽大车身, 大炮塔) ====================
function drawHeavyTank(color, darkColor) {
  // 坦克身体 - 更宽更厚
  ctx.fillStyle = color;
  ctx.fillRect(-TANK_SIZE / 2 - 3, -TANK_SIZE / 2.5, TANK_SIZE + 6, TANK_SIZE / 1.3);

  // 履带 - 更粗
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2 - 3, -TANK_SIZE / 2, TANK_SIZE + 6, TANK_SIZE / 5);
  ctx.fillRect(-TANK_SIZE / 2 - 3, TANK_SIZE / 3, TANK_SIZE + 6, TANK_SIZE / 5);

  // 装甲边缘
  ctx.strokeStyle = darkColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(-TANK_SIZE / 2 - 3, -TANK_SIZE / 2.5, TANK_SIZE + 6, TANK_SIZE / 1.3);

  // 炮塔 - 更大
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.arc(0, 0, TANK_SIZE / 2.5, 0, Math.PI * 2);
  ctx.fill();

  // 炮管 - 更粗
  ctx.fillStyle = darkColor;
  ctx.fillRect(0, -TANK_SIZE / 7, TANK_SIZE / 2 + 3, TANK_SIZE / 3.5);
}

// ==================== 轻型坦克 (流线型, 紧凑) ====================
function drawLightTank(color, darkColor, lightColor) {
  // 坦克身体 - 流线型 (用多边形)
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 2, -TANK_SIZE / 4);
  ctx.lineTo(TANK_SIZE / 2 + 5, -TANK_SIZE / 5);
  ctx.lineTo(TANK_SIZE / 2 + 5, TANK_SIZE / 5);
  ctx.lineTo(-TANK_SIZE / 2, TANK_SIZE / 4);
  ctx.closePath();
  ctx.fill();

  // 履带 - 紧凑
  ctx.fillStyle = darkColor;
  ctx.fillRect(-TANK_SIZE / 2.5, -TANK_SIZE / 3, TANK_SIZE * 0.7, TANK_SIZE / 7);
  ctx.fillRect(-TANK_SIZE / 2.5, TANK_SIZE / 5, TANK_SIZE * 0.7, TANK_SIZE / 7);

  // 炮塔 - 较小偏前
  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.arc(TANK_SIZE / 6, 0, TANK_SIZE / 4.5, 0, Math.PI * 2);
  ctx.fill();

  // 炮管 - 细短
  ctx.fillStyle = darkColor;
  ctx.fillRect(TANK_SIZE / 6, -TANK_SIZE / 16, TANK_SIZE / 3, TANK_SIZE / 8);

  // 速度条纹装饰
  ctx.strokeStyle = lightColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-TANK_SIZE / 3, 0);
  ctx.lineTo(-TANK_SIZE / 6, 0);
  ctx.stroke();
}

// ==================== 激光坦克 (科技风格, 发光炮管) ====================
function drawLaserTank(color, darkColor, lightColor) {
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

// ==================== 喷火坦克 (厚重喷嘴, 燃料罐) ====================
function drawFlamethrowerTank(color, darkColor) {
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

// ==================== 寒冰坦克 (冰晶风格, 发光效果) ====================
function drawIceTank(color, darkColor, lightColor) {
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

// ==================== 绘制血条 ====================
function drawHealthBar(player, color) {
  const healthBarWidth = 50;
  const healthBarHeight = 6;
  const maxHealth = player.tankType?.maxHealth || 100;
  const healthPercent = player.health / maxHealth;

  ctx.fillStyle = "#333";
  ctx.fillRect(
    player.x - healthBarWidth / 2,
    player.y - TANK_SIZE / 2 - 15,
    healthBarWidth,
    healthBarHeight
  );

  ctx.fillStyle = player.health > 30 ? color : "#f44336";
  ctx.fillRect(
    player.x - healthBarWidth / 2,
    player.y - TANK_SIZE / 2 - 15,
    healthBarWidth * healthPercent,
    healthBarHeight
  );
}

// ==================== 绘制所有玩家 ====================
export function drawPlayers(players = null) {
  const playerList = players || gameState.players;
  for (const id in playerList) {
    const player = playerList[id];
    if (player.health > 0) {
      drawTank(player, parseInt(id));
    }
  }
}

// ==================== 绘制激光 ====================
export function drawLasers(lasers = null) {
  const laserList = lasers || gameState.lasers || [];
  const now = Date.now();
  
  for (const laser of laserList) {
    // 检查是否过期
    const elapsed = now - laser.startTime;
    if (elapsed >= laser.duration) continue;
    
    // 计算激光强度 (开始时最亮，结束时消失)
    const intensity = 1 - (elapsed / laser.duration);
    
    ctx.save();
    
    // 激光从坦克前方射出
    const startOffset = TANK_SIZE / 2;
    const startX = laser.x + Math.cos(laser.angle) * startOffset;
    const startY = laser.y + Math.sin(laser.angle) * startOffset;
    
    // 计算激光终点 (使用激光射程，默认600)
    const laserRange = laser.range || 600;
    const endX = startX + Math.cos(laser.angle) * laserRange;
    const endY = startY + Math.sin(laser.angle) * laserRange;
    
    // 激光束宽度随机微弱抖动
    const jitter = (Math.random() - 0.5) * 2;
    
    // 设置圆形线帽
    ctx.lineCap = 'round';
    
    // 外发光
    ctx.strokeStyle = `rgba(0, 255, 255, ${intensity * 0.3})`;
    ctx.lineWidth = 20 + jitter;
    ctx.shadowColor = "#00ffff";
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    
    // 中间亮光
    ctx.strokeStyle = `rgba(0, 200, 255, ${intensity * 0.6})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    
    // 核心光线
    ctx.strokeStyle = `rgba(255, 255, 255, ${intensity})`;
    ctx.lineWidth = 3;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    
    ctx.restore();
  }
}

// ==================== 绘制火焰 ====================
export function drawFlames(flames = null) {
  const flameList = flames || gameState.flames || [];
  const now = Date.now();
  
  for (const flame of flameList) {
    // 检查是否过期
    const elapsed = now - flame.startTime;
    if (elapsed >= flame.duration) continue;
    
    // 计算火焰强度
    const intensity = 1 - (elapsed / flame.duration);
    
    ctx.save();
    ctx.translate(flame.x, flame.y);
    ctx.rotate(flame.angle);
    
    // 火焰锥形范围
    const flameLength = TANK_SIZE * 3;
    const flameSpread = Math.PI / 6; // 30度扩散
    
    // 绘制多层火焰效果
    for (let layer = 3; layer >= 0; layer--) {
      const layerSize = flameLength * (1 - layer * 0.15);
      const alpha = intensity * (0.3 + layer * 0.2);
      
      // 火焰颜色渐变 (外层橙色，内层黄白)
      let color;
      if (layer === 0) color = `rgba(255, 50, 0, ${alpha})`;
      else if (layer === 1) color = `rgba(255, 100, 0, ${alpha})`;
      else if (layer === 2) color = `rgba(255, 200, 50, ${alpha})`;
      else color = `rgba(255, 255, 200, ${alpha * 0.8})`;
      
      const startOffset = TANK_SIZE / 2;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(startOffset, 0);
      ctx.lineTo(
        startOffset + layerSize,
        -Math.tan(flameSpread) * layerSize
      );
      ctx.lineTo(
        startOffset + layerSize,
        Math.tan(flameSpread) * layerSize
      );
      ctx.closePath();
      ctx.fill();
    }
    
    // 添加随机火焰粒子
    const particleCount = Math.floor(5 * intensity);
    for (let i = 0; i < particleCount; i++) {
      const dist = TANK_SIZE / 2 + Math.random() * flameLength * 0.8;
      const spread = (Math.random() - 0.5) * flameSpread * 2;
      const particleX = dist * Math.cos(spread);
      const particleY = dist * Math.sin(spread);
      const particleSize = 3 + Math.random() * 5;
      
      ctx.fillStyle = `rgba(255, ${150 + Math.random() * 100}, 0, ${intensity * 0.8})`;
      ctx.beginPath();
      ctx.arc(particleX, particleY, particleSize, 0, Math.PI * 2);
      ctx.fill();
    }
    
    ctx.restore();
  }
}

// ==================== 完整绘制帧 ====================

