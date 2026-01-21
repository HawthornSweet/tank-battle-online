import { keys, gameMode, ws, gameState } from './state.js';

// ==================== 键盘事件处理 ====================
export function setupInputHandlers() {
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("keyup", handleKeyUp);
}

function handleKeyDown(e) {
  // 玩家1 - WASD + 空格
  switch (e.code) {
    case "KeyW":
      keys.p1.up = true;
      e.preventDefault();
      break;
    case "KeyS":
      keys.p1.down = true;
      e.preventDefault();
      break;
    case "KeyA":
      keys.p1.left = true;
      e.preventDefault();
      break;
    case "KeyD":
      keys.p1.right = true;
      e.preventDefault();
      break;
    case "Space":
      keys.p1.shoot = true;
      e.preventDefault();
      // 联机模式射击由 updates 循环处理
      break;
  }

  // 玩家2 - 方向键 + Enter (仅本地模式)
  switch (e.code) {
    case "ArrowUp":
      keys.p2.up = true;
      e.preventDefault();
      break;
    case "ArrowDown":
      keys.p2.down = true;
      e.preventDefault();
      break;
    case "ArrowLeft":
      keys.p2.left = true;
      e.preventDefault();
      break;
    case "ArrowRight":
      keys.p2.right = true;
      e.preventDefault();
      break;
    case "Enter":
      keys.p2.shoot = true;
      e.preventDefault();
      break;
  }
}

function handleKeyUp(e) {
  // 玩家1
  switch (e.code) {
    case "KeyW":
      keys.p1.up = false;
      break;
    case "KeyS":
      keys.p1.down = false;
      break;
    case "KeyA":
      keys.p1.left = false;
      break;
    case "KeyD":
      keys.p1.right = false;
      break;
    case "Space":
      keys.p1.shoot = false;
      break;
  }

  // 玩家2
  switch (e.code) {
    case "ArrowUp":
      keys.p2.up = false;
      break;
    case "ArrowDown":
      keys.p2.down = false;
      break;
    case "ArrowLeft":
      keys.p2.left = false;
      break;
    case "ArrowRight":
      keys.p2.right = false;
      break;
    case "Enter":
      keys.p2.shoot = false;
      break;
  }
}
