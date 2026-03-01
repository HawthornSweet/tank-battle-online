import { GAME_WIDTH, GAME_HEIGHT, updateGameDimensions } from './constants.js';
import { initCanvas, gameMode, ctx } from './state.js';
import { setupInputHandlers } from './input.js';
import { cacheElements, showScreen, getElements, initLobbyUI, setLobbyDefaults as setLobbyUIDefaults } from './ui.js';
import { drawBackground } from './renderer.js';
import { startLocalGame, restartLocalGame } from './game-local.js';
import { startOnlineGame, restartOnlineGame } from './game-online.js';
import { startLobby, stopLobbyLoop, leaveLobby, setLobbyDefaults as setLobbyGameDefaults, closeShopUI } from './game-lobby.js';
import { loginPlayer, spendCoins } from './profile.js';
import { initVirtualControls } from './virtual-joystick.js';

// ==================== 屏幕尺寸更新 ====================
function updateCanvasSize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  
  // 更新全局常量
  updateGameDimensions(width, height);
  
  // 更新 Canvas 尺寸
  const canvas = document.getElementById("gameCanvas");
  if (canvas) {
    canvas.width = width;
    canvas.height = height;
  }
  
  // 如果在菜单界面，重绘背景
  if (!gameMode) {
    drawBackground(width, height);
  }
}

// 监听窗口调整
window.addEventListener('resize', updateCanvasSize);

// ==================== 初始化 ====================
export function init() {
  // 初始化Canvas
  initCanvas();
  
  // 初始化尺寸
  updateCanvasSize();
  
  // 缓存DOM元素
  cacheElements();
  
  // 设置输入处理
  setupInputHandlers();
  
  // 绑定按钮事件
  bindEvents();
  
  // 初始化大厅UI
  initLobbyUI();
  
  // 初始化虚拟触摸控制
  initVirtualControls();
  
  // 显示登录
  showScreen("login");
  
  // 开始菜单动画
  drawMenuLoop();
}

// ==================== 绑定事件 ====================
function bindEvents() {
  const elements = getElements();
  
  // 重新开始按钮
  if (elements.restartBtn) {
    elements.restartBtn.addEventListener("click", () => {
      if (gameMode === "local") {
        restartLocalGame();
      } else {
        restartOnlineGame();
      }
    });
  }

  // 返回大厅按钮
  const returnLobbyBtn = document.getElementById("returnLobbyBtn");
  if (returnLobbyBtn) {
    returnLobbyBtn.addEventListener("click", () => {
      startLobby();
    });
  }

  // 登录按钮
  if (elements.loginBtn) {
    elements.loginBtn.addEventListener("click", () => handleLogin());
  }
  if (elements.playerIdInput) {
    elements.playerIdInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        handleLogin();
      }
    });
  }
}

// ==================== 菜单背景动画 ====================
let menuAnimationId = null;

function drawMenuLoop() {
  if (gameMode === null) {
    drawBackground(GAME_WIDTH, GAME_HEIGHT);
    menuAnimationId = requestAnimationFrame(drawMenuLoop);
  }
}

function stopMenuLoop() {
  if (menuAnimationId) {
    cancelAnimationFrame(menuAnimationId);
    menuAnimationId = null;
  }
}

// ==================== 返回菜单 ====================
function returnToMenu() {
  leaveLobby();
  
  // 重置画布尺寸
  const canvas = document.getElementById("gameCanvas");
  if (canvas) {
    canvas.width = GAME_WIDTH;
    canvas.height = GAME_HEIGHT;
  }
  
  showScreen("menu");
}

// ==================== 暴露全局函数（供HTML onclick调用） ====================
window.startLocalGame = startLocalGame;
window.startOnlineGame = startOnlineGame;
window.startLobby = startLobby;
window.returnToMenu = returnToMenu;
import { toggleLobbyConfig } from './ui.js';
window.toggleLobbyConfig = toggleLobbyConfig;
window.toggleLobbyConfig = toggleLobbyConfig;
window.spendCoins = spendCoins;
import { buyItem } from './profile.js';
window.buyItem = async (itemId) => {
  console.log(`[DEBUG] window.buyItem called with itemId: ${itemId}`);
  let cost = 0;
  if (itemId === 'medkit') cost = 100;
  if (itemId === 'super_medkit') cost = 200;
  
  if (confirm(`确定要花费 ${cost} 金币购买此物品吗？`)) {
    console.log(`[DEBUG] User confirmed purchase for ${itemId}`);
    const success = await buyItem(itemId, cost);
    console.log(`[DEBUG] buyItem result for ${itemId}: ${success}`);
    if (success) {
      alert('购买成功！');
      // 更新商店UI
      const p = document.getElementById(`owned-${itemId}`);
      if (p) p.textContent = (parseInt(p.textContent) || 0) + 1;
      // 更新金币显示
      const coinEl = document.getElementById('coinCount');
      // refreshProfileUI handled in profile.js but simpler check here
    } else {
      alert('购买失败：金币不足或发生错误');
    }
  } else {
    console.log(`[DEBUG] User cancelled purchase for ${itemId}`);
  }
};

// 商店分类切换
window.switchShopCategory = (category) => {
  // 更新 Tab 样式
  document.querySelectorAll('.shop-tab').forEach(tab => {
    tab.classList.remove('active');
  });
  document.querySelector(`.shop-tab[onclick*="${category}"]`)?.classList.add('active');
  
  // 切换分类显示
  document.querySelectorAll('.shop-category').forEach(cat => {
    cat.classList.remove('active');
  });
  if (category === 'medical') {
    document.getElementById('shopMedical')?.classList.add('active');
  } else if (category === 'tanks') {
    document.getElementById('shopTanks')?.classList.add('active');
    // 更新坦克购买按钮状态
    updateTankShopButtons();
  }
};

// 更新坦克商店按钮状态
function updateTankShopButtons() {
  import('./profile.js').then(m => {
    const profile = m.getPlayerProfile();
    if (!profile) return;
    
    const ownedTanks = profile.ownedTanks || [];
    
    // 激光坦克
    const laserBtn = document.getElementById('btn-buy-laser');
    if (laserBtn) {
      if (ownedTanks.includes('laser')) {
        laserBtn.textContent = '已拥有';
        laserBtn.disabled = true;
        laserBtn.classList.add('owned-btn');
      } else {
        laserBtn.textContent = '购买';
        laserBtn.disabled = false;
        laserBtn.classList.remove('owned-btn');
      }
    }
    
    // 喷火坦克
    const flameBtn = document.getElementById('btn-buy-flamethrower');
    if (flameBtn) {
      if (ownedTanks.includes('flamethrower')) {
        flameBtn.textContent = '已拥有';
        flameBtn.disabled = true;
        flameBtn.classList.add('owned-btn');
      } else {
        flameBtn.textContent = '购买';
        flameBtn.disabled = false;
        flameBtn.classList.remove('owned-btn');
      }
    }
    
    // 寒冰坦克
    const iceBtn = document.getElementById('btn-buy-ice');
    if (iceBtn) {
      if (ownedTanks.includes('ice')) {
        iceBtn.textContent = '已拥有';
        iceBtn.disabled = true;
        iceBtn.classList.add('owned-btn');
      } else {
        iceBtn.textContent = '购买';
        iceBtn.disabled = false;
        iceBtn.classList.remove('owned-btn');
      }
    }
  });
}

// 购买坦克
import { buyTank } from './profile.js';
window.buyTank = async (tankId) => {
  const prices = { laser: 1000, flamethrower: 500, ice: 400 };
  const names = { laser: '激光坦克', flamethrower: '喷火坦克', ice: '寒冰坦克' };
  const cost = prices[tankId];
  
  if (!cost) {
    console.log('[DEBUG] buyTank: unknown tankId', tankId);
    return;
  }
  
  console.log(`[DEBUG] buyTank called for ${tankId}, cost: ${cost}`);
  
  const success = await buyTank(tankId, cost);
  if (success) {
    alert(`购买成功！${names[tankId]} 已解锁。`);
    updateTankShopButtons();
    // 刷新坦克选择面板
    initLobbyUI(null);
  } else {
    alert('购买失败：金币不足或已拥有');
  }
};

window.closeShop = () => {
  console.log('[DEBUG] window.closeShop called');
  closeShopUI();
};
window.useItem = (itemId) => {
  alert('将在对战中实现道具使用功能');
};

async function handleLogin() {
  const elements = getElements();
  if (!elements.playerIdInput || !elements.loginBtn) return;

  const playerId = elements.playerIdInput.value.trim();
  if (!playerId) {
    if (elements.loginError) elements.loginError.textContent = "请输入玩家 ID";
    return;
  }

  if (elements.loginError) elements.loginError.textContent = "";
  elements.loginBtn.disabled = true;
  elements.playerIdInput.disabled = true;

  try {
    const result = await loginPlayer(playerId);
    setLobbyUIDefaults(result.profile.color, result.profile.tankType);
    setLobbyGameDefaults(result.profile.color, result.profile.tankType);
    if (result.bonus > 0) {
      alert(`每日首次登录奖励！\n获得 ${result.bonus} 金币`);
    }
    showScreen("menu");
  } catch (err) {
    if (elements.loginError) elements.loginError.textContent = err.message || "登录失败";
  } finally {
    elements.loginBtn.disabled = false;
    elements.playerIdInput.disabled = false;
  }
}

// ==================== 页面加载完成后初始化 ====================
document.addEventListener("DOMContentLoaded", init);
