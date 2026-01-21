import { keys, gameMode } from './state.js';

// ==================== 虚拟摇杆控制模块 ====================

let joystickBase = null;
let joystickThumb = null;
let fireBtn = null;
let touchControls = null;

let joystickActive = false;
let joystickStartX = 0;
let joystickStartY = 0;
let joystickTouchId = null;

const JOYSTICK_MAX_DIST = 40; // 最大拖动距离
const DEAD_ZONE = 10; // 死区

// 导出摇杆状态供 game-online.js 直接使用
export const joystickState = {
  active: false,
  angle: 0,    // 摇杆方向角度 (弧度)
  magnitude: 0 // 摇杆拖动程度 (0-1)
};

// ==================== 初始化 ====================
export function initVirtualControls() {
  touchControls = document.getElementById('touchControls');
  joystickBase = document.getElementById('joystickBase');
  joystickThumb = document.getElementById('joystickThumb');
  fireBtn = document.getElementById('fireBtn');

  if (!joystickBase || !joystickThumb || !fireBtn) {
    console.warn('Virtual controls elements not found');
    return;
  }

  // 摇杆事件
  joystickBase.addEventListener('touchstart', onJoystickStart, { passive: false });
  joystickBase.addEventListener('mousedown', onJoystickStart);

  document.addEventListener('touchmove', onJoystickMove, { passive: false });
  document.addEventListener('mousemove', onJoystickMove);

  document.addEventListener('touchend', onJoystickEnd);
  document.addEventListener('touchcancel', onJoystickEnd);
  document.addEventListener('mouseup', onJoystickEnd);

  // 发射按钮事件
  fireBtn.addEventListener('touchstart', onFireStart, { passive: false });
  fireBtn.addEventListener('mousedown', onFireStart);
  fireBtn.addEventListener('touchend', onFireEnd);
  fireBtn.addEventListener('touchcancel', onFireEnd);
  fireBtn.addEventListener('mouseup', onFireEnd);
  fireBtn.addEventListener('mouseleave', onFireEnd);
}

// ==================== 显示/隐藏控制 ====================
export function showVirtualControls() {
  if (touchControls) {
    touchControls.style.display = 'block';
  }
}

export function hideVirtualControls() {
  if (touchControls) {
    touchControls.style.display = 'none';
  }
  resetJoystick();
  keys.p1.shoot = false;
}

// ==================== 摇杆事件处理 ====================
function onJoystickStart(e) {
  e.preventDefault();
  joystickActive = true;

  if (e.touches) {
    joystickTouchId = e.touches[0].identifier;
    const rect = joystickBase.getBoundingClientRect();
    joystickStartX = rect.left + rect.width / 2;
    joystickStartY = rect.top + rect.height / 2;
  } else {
    const rect = joystickBase.getBoundingClientRect();
    joystickStartX = rect.left + rect.width / 2;
    joystickStartY = rect.top + rect.height / 2;
  }
}

function onJoystickMove(e) {
  if (!joystickActive) return;

  let clientX, clientY;
  if (e.touches) {
    const touch = Array.from(e.touches).find(t => t.identifier === joystickTouchId);
    if (!touch) return;
    clientX = touch.clientX;
    clientY = touch.clientY;
    e.preventDefault();
  } else {
    clientX = e.clientX;
    clientY = e.clientY;
  }

  let dx = clientX - joystickStartX;
  let dy = clientY - joystickStartY;
  const dist = Math.sqrt(dx * dx + dy * dy);

  // 限制最大距离
  if (dist > JOYSTICK_MAX_DIST) {
    dx = (dx / dist) * JOYSTICK_MAX_DIST;
    dy = (dy / dist) * JOYSTICK_MAX_DIST;
  }

  // 更新摇杆位置
  joystickThumb.style.transform = `translate(${dx}px, ${dy}px)`;

  // 更新摇杆状态（直接方向控制）
  if (dist < DEAD_ZONE) {
    joystickState.active = false;
    joystickState.magnitude = 0;
  } else {
    joystickState.active = true;
    joystickState.angle = Math.atan2(dy, dx); // 计算方向角度
    joystickState.magnitude = Math.min(dist / JOYSTICK_MAX_DIST, 1); // 0-1
  }
}

function onJoystickEnd(e) {
  if (e.touches) {
    // 检查是否是我们跟踪的触摸
    const touch = Array.from(e.changedTouches || []).find(t => t.identifier === joystickTouchId);
    if (!touch && e.type !== 'touchcancel') return;
  }

  if (!joystickActive) return;
  resetJoystick();
}

function resetJoystick() {
  joystickActive = false;
  joystickTouchId = null;
  if (joystickThumb) {
    joystickThumb.style.transform = 'translate(0, 0)';
  }
  // 重置摇杆状态
  joystickState.active = false;
  joystickState.magnitude = 0;
}

// ==================== 发射按钮事件处理 ====================
function onFireStart(e) {
  e.preventDefault();
  keys.p1.shoot = true;
}

function onFireEnd(e) {
  keys.p1.shoot = false;
}
