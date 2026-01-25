# AGENTS.md

本仓库的 AI 编程助手操作指南。

## 项目概述
- 基于浏览器的坦克对战游戏：本地双人 + 大厅联机邀请对战 + 个人档案/商店。
- 大厅机制包含玩家碰撞邀请、练习稻草人与商人商店触发。
- 前端使用 HTML5 Canvas + 原生 JS（ESM 模块），支持键盘与移动端虚拟摇杆。
- Node.js 服务器提供静态文件服务、WebSocket 与 JSON API（登录/档案/商店）。

## 入口文件
- 服务端：`server/index.js`（由 `npm start` 启动）。
- 客户端：`public/index.html` -> `public/js/main.js`。
- 旧版服务端：`server.js`（`npm start` 不使用此文件；除非特别要求，否则避免修改）。

## 常用命令
- 安装依赖：`npm install`
- 运行项目：`npm start`（服务地址 `http://localhost:3000`）

## 核心模块
- 大厅（客户端）：`public/js/game-lobby.js`
- 大厅（服务端）：`server/lobby.js`
- 战斗（客户端）：`public/js/game-online.js`
- 战斗（服务端）：`server/battle.js`
- 本地游戏：`public/js/game-local.js`
- 渲染模块：`public/js/renderer.js`
- 输入：`public/js/input.js`（键盘）、`public/js/virtual-joystick.js`（触控）
- 碰撞检测：`public/js/collision.js`
- UI/菜单：`public/js/ui.js`
- 玩家档案/商店：`public/js/profile.js` + `server/player-store.js`
- 全局状态：`public/js/state.js`

## 数据存储
- 玩家数据持久化至 `server/data/player-saves.json`（自动创建，包含金币/击杀/库存/已购坦克/登录奖励等）。
- 除非特别要求，否则不要手动编辑或提交存档数据。

## JSON API（服务端）
- `POST /api/login`：登录并触发每日奖励。
- `POST /api/profile`：更新玩家颜色/坦克配置（禁止客户端直接改 coins）。
- `POST /api/buy`：购买道具（如医疗包）。
- `POST /api/buyTank`：购买可解锁坦克（激光/喷火/寒冰）。

## 游戏常量与同步
游戏常量分布在多个位置。修改游戏逻辑时请保持同步：
- 客户端常量：`public/js/constants.js`
- 服务端常量 + 障碍物：`server/utils.js`
- 客户端障碍物生成：`public/js/state.js`

如果修改了竞技场大小、坦克尺寸、子弹大小或障碍物规则，请务必同步更新以上三处。
如新增/调整坦克或特效：
- 坦克数据：`public/js/constants.js`
- 特殊坦克默认值与服务端校验：`server/battle.js`（`TANK_TYPE_DEFAULTS`）
- 渲染/外观：`public/js/renderer.js`、`public/js/game-lobby.js`
- 商店与配置 UI：`public/index.html`、`public/js/ui.js`

## WebSocket 消息类型（概览）
- 大厅客户端 -> 服务端：`joinLobby`、`lobbyMove`、`lobbyShoot`、`updateTank`、`inviteBattle`、`respondInvite`、`startBattle`、`leaveLobby`
- 战斗客户端 -> 服务端：`confirmBattleStart`、`join`（旧联机入口）、`move`、`shoot`、`bulletHit`、`laserHit`、`flameHit`、`restart`、`returnToLobby`、`useItem`
- 服务端 -> 客户端包括：
  - 大厅：`lobbyJoined`、`playerJoinedLobby`、`playerLeftLobby`、`lobbyPlayerMoved`、`lobbyPlayerUpdated`、`lobbyBulletFired`、`lobbyScarecrowUpdate`、`battleInvite`、`inviteSent`、`inviteAccepted`、`inviteRejected`、`inviteCooldown`
  - 对战：`battleStart`、`joined`、`waiting`、`gameStart`、`playerMoved`、`bulletFired`、`laserFired`、`flameFired`、`playerHit`、`itemUsed`、`gameOver`、`playerLeft`、`gameRestart`、`returnedToLobby`、`redirectToLobby`

添加新消息类型时，请同时更新客户端和服务端的处理逻辑，并同步 `server/index.js` 的消息分发条件。

## UI 注意事项
- 覆盖层界面位于 `public/index.html`；通过 `public/js/ui.js` 中的 `showScreen` 切换显示。
- 大厅渲染使用 `public/js/game-lobby.js` 中的自定义逻辑，每帧执行；避免在绘制循环中执行耗时操作。
- 商店/道具/UI 控件新增时，请同时更新 HTML 与 CSS，并在 `public/js/main.js` 或 `public/js/ui.js` 中绑定事件。
- 移动端触控控件位于 `#touchControls`（`public/index.html` + `public/js/virtual-joystick.js`）。

## 验证测试
- 目前没有自动化测试。修改后请运行 `npm start` 并手动进行冒烟测试：
  - 登录流程
  - 进入大厅并移动
  - 邀请并开始战斗
  - 稻草人射击与商店触发（商人碰撞）
  - 射击/命中/游戏结束（含激光/喷火/寒冰特效）
  - 商店购买与道具使用（医疗包/超级医疗包）
  - 坦克购买与大厅配置同步
  - 移动端触控（虚拟摇杆/开火/道具）
