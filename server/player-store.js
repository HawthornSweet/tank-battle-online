const fs = require('fs');
const path = require('path');

const STORE_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(STORE_DIR, 'player-saves.json');
const STORE_VERSION = 1;
const AUTO_SAVE_BASE_MS = 30000;
const AUTO_SAVE_JITTER_MS = 10000;

const DEFAULT_COLOR = {
  name: '绿色',
  primary: '#4CAF50',
  light: '#8BC34A',
  dark: '#388E3C',
};

const DEFAULT_TANK = {
  id: 'assault',
  name: '突击型',
  description: '均衡型坦克',
  maxHealth: 100,
  moveSpeed: 2.5,
  rotationSpeed: 0.05,
  bulletSpeed: 6,
  damage: 20,
  maxAmmo: 8,
  reloadTime: 2000,
  fireRate: 150,
};

let store = { version: STORE_VERSION, players: {}, updatedAt: null };
let dirty = false;
let autosaveTimer = null;

function ensureStoreDir() {
  fs.mkdirSync(STORE_DIR, { recursive: true });
}

function normalizeId(rawId) {
  return String(rawId || '').trim();
}

function loadStore() {
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.players && typeof parsed.players === 'object') {
      store = {
        version: parsed.version || STORE_VERSION,
        players: parsed.players,
        updatedAt: parsed.updatedAt || null,
      };
    }
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('无法读取玩家存档，将使用空存档:', err.message);
    }
  }
}

function markDirty() {
  dirty = true;
}

function getOrCreatePlayer(rawId) {
  const id = normalizeId(rawId);
  if (!id) return null;

  if (!store.players[id]) {
    store.players[id] = {
      id,
      color: { ...DEFAULT_COLOR },
      tankType: { ...DEFAULT_TANK },
      coins: 0,
      kills: 0,
    };
    markDirty();
  }

  return store.players[id];
}

function updatePlayer(rawId, patch = {}) {
  const player = getOrCreatePlayer(rawId);
  if (!player) return null;

  let changed = false;
  if (patch.color && typeof patch.color === 'object') {
    player.color = { ...patch.color };
    changed = true;
  }
  if (patch.tankType && typeof patch.tankType === 'object') {
    player.tankType = { ...patch.tankType };
    changed = true;
  }
  if (patch.coins !== undefined) {
    const coins = Number(patch.coins);
    if (Number.isFinite(coins)) {
      player.coins = Math.max(0, Math.floor(coins));
      changed = true;
    }
  }

  if (changed) markDirty();
  return player;
}

function addKillReward(rawId) {
  const player = getOrCreatePlayer(rawId);
  if (!player) return null;

  player.coins = (player.coins || 0) + 50;
  player.kills = (player.kills || 0) + 1;
  markDirty();
  
  return player;
}

function processLogin(rawId) {
  const player = getOrCreatePlayer(rawId);
  if (!player) return { player: null, bonus: 0 };

  const now = new Date();
  const today = now.toDateString(); // "Mon Jan 19 2026"
  
  let bonus = 0;
  if (player.lastLoginDate !== today) {
    player.coins += 100;
    player.lastLoginDate = today;
    bonus = 100;
    markDirty();
  }

  return { player, bonus };
}

function buyItem(rawId, itemId, cost) {
  const player = getOrCreatePlayer(rawId);
  if (!player) return false;

  if (player.coins < cost) return false;

  player.coins -= cost;
  if (!player.inventory) player.inventory = {};
  player.inventory[itemId] = (player.inventory[itemId] || 0) + 1;
  
  markDirty();
  return true;
}

function consumeItem(rawId, itemId) {
  const player = getOrCreatePlayer(rawId);
  if (!player) return false;

  if (!player.inventory || !player.inventory[itemId] || player.inventory[itemId] <= 0) {
    return false;
  }

  player.inventory[itemId] -= 1;
  markDirty();
  return true;
}

function buyTank(rawId, tankId, cost) {
  const player = getOrCreatePlayer(rawId);
  if (!player) return false;

  // 检查金币
  if (player.coins < cost) return false;
  
  // 检查是否已拥有
  if (!player.ownedTanks) player.ownedTanks = [];
  if (player.ownedTanks.includes(tankId)) return false;
  
  // 扣除金币并添加坦克
  player.coins -= cost;
  player.ownedTanks.push(tankId);
  markDirty();
  return true;
}

function saveNow() {
  if (!dirty) return false;
  ensureStoreDir();
  store.updatedAt = new Date().toISOString();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
  dirty = false;
  return true;
}

function scheduleNextSave() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  const jitter = Math.floor(Math.random() * AUTO_SAVE_JITTER_MS);
  autosaveTimer = setTimeout(() => {
    saveNow();
    scheduleNextSave();
  }, AUTO_SAVE_BASE_MS + jitter);
}

function startAutoSave() {
  if (autosaveTimer) return;
  scheduleNextSave();
}

function initStore() {
  loadStore();
  startAutoSave();
}

module.exports = {
  initStore,
  getOrCreatePlayer,
  updatePlayer,
  saveNow,
  processLogin,
  buyItem,
  consumeItem,
  addKillReward,
  buyTank,
};
