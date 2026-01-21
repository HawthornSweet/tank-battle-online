import { TANK_SIZE } from './constants.js';
import { gameState } from './state.js';

// ==================== 矩形碰撞检测 ====================
export function rectCollision(x1, y1, w1, h1, x2, y2, w2, h2) {
  return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
}

// ==================== 坦克与障碍物碰撞 ====================
export function checkObstacleCollision(x, y, obstacles = null) {
  const obs = obstacles || gameState.obstacles;
  for (const ob of obs) {
    if (
      rectCollision(
        x - TANK_SIZE / 2,
        y - TANK_SIZE / 2,
        TANK_SIZE,
        TANK_SIZE,
        ob.x,
        ob.y,
        ob.width,
        ob.height
      )
    ) {
      return true;
    }
  }
  return false;
}

// ==================== 坦克与坦克碰撞 ====================
export function checkTankCollision(x, y, myId, players = null) {
  const playerList = players || gameState.players;
  for (const id in playerList) {
    if (parseInt(id) !== myId) {
      const other = playerList[id];
      const dx = x - other.x;
      const dy = y - other.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < TANK_SIZE) {
        return true;
      }
    }
  }
  return false;
}

// ==================== 点与矩形碰撞 ====================
export function pointInRect(px, py, rx, ry, rw, rh) {
  return px > rx && px < rx + rw && py > ry && py < ry + rh;
}

// ==================== 圆与圆碰撞 ====================
export function circleCollision(x1, y1, r1, x2, y2, r2) {
  const dx = x1 - x2;
  const dy = y1 - y2;
  const dist = Math.sqrt(dx * dx + dy * dy);
  return dist < r1 + r2;
}
