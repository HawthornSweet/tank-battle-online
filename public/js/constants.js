// ==================== 颜色配置 ====================
export const COLORS = [
  { name: "绿色", primary: "#4CAF50", light: "#8BC34A", dark: "#388E3C" },
  { name: "蓝色", primary: "#2196F3", light: "#03A9F4", dark: "#1976D2" },
  { name: "红色", primary: "#f44336", light: "#ff7961", dark: "#ba000d" },
  { name: "紫色", primary: "#9C27B0", light: "#CE93D8", dark: "#7B1FA2" },
  { name: "橙色", primary: "#FF9800", light: "#FFB74D", dark: "#F57C00" },
  { name: "青色", primary: "#00BCD4", light: "#4DD0E1", dark: "#0097A7" },
  { name: "粉色", primary: "#E91E63", light: "#F48FB1", dark: "#C2185B" },
  { name: "黄色", primary: "#FFEB3B", light: "#FFF59D", dark: "#FBC02D" },
];

// ==================== 坦克类型 ====================
export const TANK_TYPES = [
  {
    id: "assault",
    name: "突击型",
    description: "均衡型坦克",
    maxHealth: 100,
    moveSpeed: 2.5,
    rotationSpeed: 0.05,
    bulletSpeed: 6,
    damage: 20,
    maxAmmo: 8,
    reloadTime: 2000,
    fireRate: 150,
  },
  {
    id: "sniper",
    name: "狙击型",
    description: "高伤害远程",
    maxHealth: 90,
    moveSpeed: 2.0,
    rotationSpeed: 0.04,
    bulletSpeed: 10,
    damage: 45,
    maxAmmo: 4,
    reloadTime: 2500,
    fireRate: 400,
  },
  {
    id: "heavy",
    name: "重型",
    description: "高血量高伤害",
    maxHealth: 150,
    moveSpeed: 1.8,
    rotationSpeed: 0.03,
    bulletSpeed: 5,
    damage: 30,
    maxAmmo: 6,
    reloadTime: 3000,
    fireRate: 250,
  },
  {
    id: "light",
    name: "轻型",
    description: "高速低血量",
    maxHealth: 60,
    moveSpeed: 4.0,
    rotationSpeed: 0.07,
    bulletSpeed: 7,
    damage: 15,
    maxAmmo: 10,
    reloadTime: 1500,
    fireRate: 100,
  },
  // 特殊坦克 - 需购买
  {
    id: "laser",
    name: "激光坦克",
    description: "穿透一切障碍(有距离)",
    maxHealth: 90,
    moveSpeed: 3.0,
    rotationSpeed: 0.04,
    bulletSpeed: 0,
    damage: 55.5,
    maxAmmo: 5,
    reloadTime: 2500,
    fireRate: 1000,
    special: "laser",
    laserDuration: 1000,
    laserRange: 600,
    price: 1000,
    purchasable: true,
  },
  {
    id: "flamethrower",
    name: "喷火坦克",
    description: "持续灼烧敌人",
    maxHealth: 70,
    moveSpeed: 2.2,
    rotationSpeed: 0.05,
    bulletSpeed: 0,
    damage: 20,
    maxAmmo: 2,
    reloadTime: 7000,
    fireRate: 2000,
    special: "flame",
    flameDuration: 2000,
    flameDamageInterval: 800,
    price: 500,
    purchasable: true,
  },
  {
    id: "ice",
    name: "寒冰坦克",
    description: "减速敌人，1%概率冰冻",
    maxHealth: 80,
    moveSpeed: 2.3,
    rotationSpeed: 0.045,
    bulletSpeed: 7,
    damage: 40,
    maxAmmo: 7,
    reloadTime: 2200,
    fireRate: 200,
    special: "ice",
    slowDuration: 3000,      // 减速持续3秒
    slowFactor: 0.5,         // 移动速度降低50%
    freezeChance: 0.01,      // 1%冰冻概率
    freezeDuration: 2000,    // 冰冻持续2秒
    price: 400,
    purchasable: true,
  },
];

// ==================== 游戏常量 ====================
// ==================== 游戏常量 ====================
export let GAME_WIDTH = window.innerWidth;
export let GAME_HEIGHT = window.innerHeight;

export function updateGameDimensions(width, height) {
  GAME_WIDTH = width;
  GAME_HEIGHT = height;
}

export const WORLD_WIDTH = 4000;
export const WORLD_HEIGHT = 3000;

export const TANK_SIZE = 40;
export const BULLET_SIZE = 8;
export const MOVE_SPEED = 2.5;
export const ROTATION_SPEED = 0.05;
export const BULLET_SPEED = 6;
