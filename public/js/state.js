import { GAME_WIDTH, GAME_HEIGHT } from './constants.js';

// ==================== 游戏模式 ====================
export let gameMode = null; // 'local' | 'online' | 'lobby'

export function setGameMode(mode) {
  gameMode = mode;
}

// ==================== WebSocket ====================
export let ws = null;

export function setWebSocket(socket) {
  ws = socket;
}

// ==================== 玩家ID（联机模式） ====================
export let myPlayerId = null;

export function setMyPlayerId(id) {
  myPlayerId = id;
}

// ==================== 玩家档案 ====================
export let playerProfile = null;

export function setPlayerProfile(profile) {
  playerProfile = profile;
}

export function updatePlayerProfile(patch) {
  if (!playerProfile) return;
  playerProfile = { ...playerProfile, ...patch };
}

// ==================== 选择状态 ====================
export let colorSelectPhase = 0;
export let selectedColors = { 1: null, 2: null };
export let tankSelectPhase = 0;
export let selectedTanks = { 1: null, 2: null };

export function setColorSelectPhase(phase) {
  colorSelectPhase = phase;
}

export function setSelectedColor(playerId, color) {
  selectedColors[playerId] = color;
}

export function resetSelectedColors() {
  selectedColors = { 1: null, 2: null };
}

export function setTankSelectPhase(phase) {
  tankSelectPhase = phase;
}

export function setSelectedTank(playerId, tank) {
  selectedTanks[playerId] = tank;
}

export function resetSelectedTanks() {
  selectedTanks = { 1: null, 2: null };
}

// ==================== 游戏状态 ====================
export let gameState = {
  players: {},
  bullets: [],
  lasers: [],
  flames: [],
  obstacles: [],
  gameStarted: false,
  gameOver: false,
};

export function setGameState(state) {
  gameState = state;
}

export function resetGameState() {
  gameState = {
    players: {},
    bullets: [],
    lasers: [],
    flames: [],
    obstacles: [],
    gameStarted: false,
    gameOver: false,
  };
}

// ==================== 键盘状态 ====================
export const keys = {
  p1: { up: false, down: false, left: false, right: false, shoot: false },
  p2: { up: false, down: false, left: false, right: false, shoot: false },
};

// ==================== Canvas ====================
export let canvas = null;
export let ctx = null;

export function initCanvas() {
  canvas = document.getElementById("gameCanvas");
  ctx = canvas.getContext("2d");
  return { canvas, ctx };
}

// ==================== 障碍物生成 ====================
export function generateObstacles() {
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
        if (
          x < existing.x + existing.width + 20 &&
          x + width + 20 > existing.x &&
          y < existing.y + existing.height + 20 &&
          y + height + 20 > existing.y
        ) {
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
