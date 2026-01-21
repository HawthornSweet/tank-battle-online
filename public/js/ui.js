import { COLORS, TANK_TYPES } from './constants.js';
import {
  gameState,
  selectedColors,
  selectedTanks,
  colorSelectPhase,
  tankSelectPhase,
  setColorSelectPhase,
  setSelectedColor,
  setTankSelectPhase,
  setSelectedTank,
} from './state.js';

// ==================== DOM 元素缓存 ====================
let elements = {};

export function cacheElements() {
  elements = {
    overlay: document.getElementById("overlay"),
    loginScreen: document.getElementById("loginScreen"),
    playerIdInput: document.getElementById("playerIdInput"),
    loginBtn: document.getElementById("loginBtn"),
    loginError: document.getElementById("loginError"),
    menuScreen: document.getElementById("menuScreen"),
    lobbyScreen: document.getElementById("lobbyScreen"),
    colorSelect: document.getElementById("colorSelect"),
    tankSelect: document.getElementById("tankSelect"),
    waitingScreen: document.getElementById("waitingScreen"),
    gameOverScreen: document.getElementById("gameOverScreen"),
    restartBtn: document.getElementById("restartBtn"),
    colorOptions: document.getElementById("colorOptions"),
    tankOptions: document.getElementById("tankOptions"),
    lobbyColorOptions: document.getElementById("lobbyColorOptions"),
    lobbyTankOptions: document.getElementById("lobbyTankOptions"),
    turnText: document.getElementById("turnText"),
    tankTurnText: document.getElementById("tankTurnText"),
    waitingTitle: document.getElementById("waitingTitle"),
    waitingMessage: document.getElementById("waitingMessage"),
    winnerText: document.getElementById("winnerText"),
    p1Label: document.getElementById("p1Label"),
    p2Label: document.getElementById("p2Label"),
    profileSummary: document.getElementById("profileSummary"),
    coinCount: document.getElementById("coinCount"),
    ui: document.getElementById("ui"),
    controlsHint: document.getElementById("controlsHint"),
  };
  return elements;
}

export function getElements() {
  return elements;
}

// ==================== 界面切换 ====================
export function showScreen(screenName) {
  // 隐藏所有界面
  if (elements.loginScreen) elements.loginScreen.style.display = "none";
  if (elements.menuScreen) elements.menuScreen.style.display = "none";
  if (elements.lobbyScreen) elements.lobbyScreen.style.display = "none";
  if (elements.colorSelect) elements.colorSelect.style.display = "none";
  if (elements.tankSelect) elements.tankSelect.style.display = "none";
  if (elements.waitingScreen) elements.waitingScreen.style.display = "none";
  if (elements.gameOverScreen) elements.gameOverScreen.style.display = "none";

  // 显示/隐藏UI面板
  if (elements.ui) {
    elements.ui.style.display = (screenName === "game") ? "flex" : "none";
  }

  // 显示目标界面
  switch (screenName) {
    case "login":
      if (elements.loginScreen) elements.loginScreen.style.display = "block";
      elements.overlay.classList.remove("hidden", "lobby-mode");
      break;
    case "menu":
      elements.menuScreen.style.display = "block";
      elements.overlay.classList.remove("hidden", "lobby-mode");
      break;
    case "lobby":
      if (elements.lobbyScreen) {
        elements.lobbyScreen.style.display = "block";
        // 重置面板状态：默认关闭，或者根据需求开启
        // 这里我们默认关闭配置面板，只显示按钮
        const panel = document.getElementById("lobbyPanel");
        if (panel) panel.classList.add("hidden");
        const controls = document.getElementById("lobbyControls");
        if (controls) controls.style.display = "flex";
      }
      elements.overlay.classList.remove("hidden");
      elements.overlay.classList.add("lobby-mode");
      break;
    case "colorSelect":
      elements.colorSelect.style.display = "block";
      elements.overlay.classList.remove("hidden", "lobby-mode");
      break;
    case "tankSelect":
      elements.tankSelect.style.display = "block";
      elements.overlay.classList.remove("hidden", "lobby-mode");
      break;
    case "waiting":
      elements.waitingScreen.style.display = "block";
      elements.overlay.classList.remove("hidden", "lobby-mode");
      break;
    case "gameOver":
      elements.gameOverScreen.style.display = "block";
      elements.overlay.classList.remove("hidden", "lobby-mode");
      break;
    case "game":
      elements.overlay.classList.add("hidden");
      elements.overlay.classList.remove("lobby-mode");
      break;
  }
}

// ==================== 初始化大厅UI ====================
let currentLobbyColor = COLORS[0];
let currentLobbyTank = TANK_TYPES[0];
let onTankConfigChange = null;

export function initLobbyUI(onChange) {
  onTankConfigChange = onChange;
  renderLobbyColorOptions();
  renderLobbyTankOptions();
}

export function setLobbyDefaults(color, tankType) {
  if (color) currentLobbyColor = color;
  if (tankType) currentLobbyTank = tankType;
  renderLobbyColorOptions();
  renderLobbyTankOptions();
}

export function updateProfileUI(profile) {
  if (!profile) return;
  if (elements.profileSummary) {
    const colorName = profile.color?.name || "未知颜色";
    const tankName = profile.tankType?.name || "未知型号";
    const coins = Number.isFinite(profile.coins) ? profile.coins : 0;
    elements.profileSummary.textContent = `ID: ${profile.id} | 坦克: ${tankName} | 颜色: ${colorName} | 金币: ${coins}`;
  }
  if (elements.coinCount) {
    elements.coinCount.textContent = String(profile.coins ?? 0);
  }
}

function renderLobbyColorOptions() {
  const container = elements.lobbyColorOptions;
  if (!container) return;

  container.innerHTML = "";
  COLORS.forEach((color) => {
    const btn = document.createElement("div");
    btn.className = "color-btn" + (color.primary === currentLobbyColor.primary ? " selected" : "");
    btn.style.backgroundColor = color.primary;
    btn.style.color = color.primary;
    btn.title = color.name;
    btn.onclick = () => {
      currentLobbyColor = color;
      renderLobbyColorOptions();
      if (onTankConfigChange) onTankConfigChange(color, null);
      // 发送更新到服务器
      import('./game-lobby.js').then(m => m.updateTankConfig(color, null));
    };
    container.appendChild(btn);
  });
}

// ==================== 切换大厅配置面板 ====================
export function toggleLobbyConfig() {
  const panel = document.getElementById("lobbyPanel");
  if (panel) {
    if (panel.classList.contains("hidden")) {
      panel.classList.remove("hidden");
    } else {
      panel.classList.add("hidden");
    }
  }
}

function renderLobbyTankOptions() {
  const container = elements.lobbyTankOptions;
  if (!container) return;

  // 获取玩家拥有的坦克
  import('./profile.js').then(m => {
    const profile = m.getPlayerProfile();
    const ownedTanks = profile?.ownedTanks || [];
    
    container.innerHTML = "";
    TANK_TYPES.forEach((tank) => {
      const btn = document.createElement("div");
      
      // 检查是否为需购买的坦克且未拥有
      const isPurchasable = tank.purchasable === true;
      const isOwned = ownedTanks.includes(tank.id);
      const isLocked = isPurchasable && !isOwned;
      
      btn.className = "tank-btn" + 
        (tank.id === currentLobbyTank.id ? " selected" : "") +
        (isLocked ? " locked" : "");
      
      btn.innerHTML = `<h4>${tank.name}</h4><div class="stats"><span>${tank.description}</span></div>`;
      
      if (!isLocked) {
        btn.onclick = () => {
          currentLobbyTank = tank;
          renderLobbyTankOptions();
          if (onTankConfigChange) onTankConfigChange(null, tank);
          import('./game-lobby.js').then(m => m.updateTankConfig(null, tank));
        };
      }
      container.appendChild(btn);
    });
  });
}

// ==================== 颜色选择 ====================
export function renderColorOptions(onSelect) {
  const container = elements.colorOptions;
  const turnText = elements.turnText;

  turnText.textContent = colorSelectPhase === 1 ? "玩家1 请选择颜色" : "玩家2 请选择颜色";
  turnText.style.color = colorSelectPhase === 1 ? "#4CAF50" : "#2196F3";

  container.innerHTML = "";
  COLORS.forEach((color) => {
    const btn = document.createElement("div");
    btn.className = "color-btn";
    btn.style.backgroundColor = color.primary;
    btn.style.color = color.primary;
    btn.title = color.name;

    const isSelected =
      selectedColors[1]?.primary === color.primary ||
      selectedColors[2]?.primary === color.primary;

    if (isSelected) {
      btn.classList.add("disabled");
    } else {
      btn.onclick = () => onSelect(color);
    }

    container.appendChild(btn);
  });
}

// ==================== 坦克选择 ====================
export function renderTankOptions(onSelect) {
  const container = elements.tankOptions;
  const turnText = elements.tankTurnText;

  turnText.textContent = tankSelectPhase === 1 ? "玩家1 请选择坦克" : "玩家2 请选择坦克";
  turnText.style.color =
    tankSelectPhase === 1 ? selectedColors[1].primary : selectedColors[2].primary;

  container.innerHTML = "";
  TANK_TYPES.forEach((tank) => {
    const btn = document.createElement("div");
    btn.className = "tank-btn";
    btn.innerHTML = `
      <h4>${tank.name}</h4>
      <div class="stats">
        <span>📝 ${tank.description}</span>
        <span>❤️ 血量: ${tank.maxHealth}</span>
        <span>🚀 速度: ${tank.moveSpeed}</span>
        <span>💥 伤害: ${tank.damage}</span>
        <span>🔫 弹匣: ${tank.maxAmmo}</span>
      </div>
    `;
    btn.onclick = () => onSelect(tank);
    container.appendChild(btn);
  });
}

// ==================== 更新血量UI ====================
export function updateHealthUI() {
  for (let id in gameState.players) {
    const player = gameState.players[id];
    const healthFill = document.getElementById(`health${id}`);
    const healthText = document.getElementById(`healthText${id}`);
    if (healthFill && healthText && player.tankType) {
      const maxHealth = player.tankType.maxHealth;
      const healthPercent = Math.max(0, (player.health / maxHealth) * 100);
      healthFill.style.width = `${healthPercent}%`;
      healthText.textContent = `${Math.max(0, player.health)}/${maxHealth}`;
    }
  }
}

// ==================== 更新弹药UI ====================
export function updateAmmoUI() {
  for (let id in gameState.players) {
    const player = gameState.players[id];
    const ammoBar = document.getElementById(`ammoBar${id}`);
    const ammoText = document.getElementById(`ammoText${id}`);

    if (!ammoBar || !ammoText || !player.tankType) continue;

    if (player.reloading) {
      const elapsed = Date.now() - player.reloadStartTime;
      const progress = Math.min(elapsed / player.tankType.reloadTime, 1);
      ammoBar.innerHTML = `<div class="reload-bar"><div class="reload-fill" style="width: ${progress * 100}%"></div></div>`;
      ammoText.textContent = "换弹中...";
      ammoText.style.color = "#ff9800";
    } else {
      let bulletsHtml = "";
      for (let i = 0; i < player.tankType.maxAmmo; i++) {
        const isEmpty = i >= player.ammo ? "empty" : "";
        bulletsHtml += `<div class="ammo-bullet ${isEmpty}"></div>`;
      }
      ammoBar.innerHTML = bulletsHtml;
      ammoText.textContent = `${player.ammo}/${player.tankType.maxAmmo}`;
      ammoText.style.color = player.ammo <= 2 ? "#f44336" : "#fff";
    }
  }
}

// ==================== 更新玩家标签 ====================
export function updatePlayerLabels() {
  if (selectedTanks[1]) {
    elements.p1Label.textContent = `P1 ${selectedTanks[1].name}`;
  }
  if (selectedTanks[2]) {
    elements.p2Label.textContent = `P2 ${selectedTanks[2].name}`;
  }
}

// ==================== 更新CSS变量 ====================
export function updateCSSVariables() {
  if (selectedColors[1]) {
    document.documentElement.style.setProperty("--p1-color", selectedColors[1].primary);
    document.documentElement.style.setProperty("--p1-color-light", selectedColors[1].light);
  }
  if (selectedColors[2]) {
    document.documentElement.style.setProperty("--p2-color", selectedColors[2].primary);
    document.documentElement.style.setProperty("--p2-color-light", selectedColors[2].light);
  }

  // 更新边框颜色
  const p1Info = document.querySelector(".player-info.player1");
  const p2Info = document.querySelector(".player-info.player2");
  if (p1Info && selectedColors[1]) {
    p1Info.style.borderLeftColor = selectedColors[1].primary;
  }
  if (p2Info && selectedColors[2]) {
    p2Info.style.borderRightColor = selectedColors[2].primary;
  }
}

// ==================== 显示游戏结束 ====================
export function showGameOver(winnerId) {
  const winner = gameState.players[winnerId];
  elements.winnerText.textContent = `玩家${winnerId} (${winner.color?.name || ''}) 获胜！`;
  elements.winnerText.style.color = winner.color?.primary || '#fff';
  showScreen("gameOver");
}

// ==================== 更新等待界面 ====================
export function updateWaitingScreen(title, message) {
  elements.waitingTitle.textContent = title;
  elements.waitingMessage.textContent = message;
}
