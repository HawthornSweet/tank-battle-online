// ==================== 游戏常量 ====================
const GAME_WIDTH = 4000;
const GAME_HEIGHT = 3000;
const TANK_SIZE = 40;

// ==================== 生成随机障碍物 ====================
function generateObstacles() {
  const obstacles = [];
  const numObstacles = 15 + Math.floor(Math.random() * 10);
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

module.exports = {
  GAME_WIDTH,
  GAME_HEIGHT,
  TANK_SIZE,
  generateObstacles,
};
