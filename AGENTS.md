# AGENTS.md

本仓库的 AI 编程助手操作指南。

## 项目概述
- 基于浏览器的坦克对战游戏（支持本地和局域网联机），使用 HTML5 Canvas + 原生 JS 开发。
- Node.js 服务器提供静态文件服务，并托管 WebSocket 和小型 JSON API。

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
- UI/菜单：`public/js/ui.js`
- 数据持久化：`server/player-store.js`

## 数据存储
- 玩家数据持久化至 `server/data/player-saves.json`（自动创建）。
- 除非特别要求，否则不要手动编辑或提交存档数据。

## 游戏常量与同步
游戏常量分布在多个位置。修改游戏逻辑时请保持同步：
- 客户端常量：`public/js/constants.js`
- 服务端常量 + 障碍物：`server/utils.js`
- 客户端障碍物生成：`public/js/state.js`

如果修改了竞技场大小、坦克尺寸、子弹大小或障碍物规则，请务必同步更新以上三处。

## WebSocket 消息类型（概览）
- 大厅客户端 -> 服务端：`joinLobby`、`lobbyMove`、`lobbyShoot`、`updateTank`、`inviteBattle`、`respondInvite`、`startBattle`、`leaveLobby`
- 战斗客户端 -> 服务端：`join`、`move`、`shoot`、`bulletHit`、`restart`、`returnToLobby`、`useItem`
- 服务端 -> 客户端包括：`lobbyJoined`、`playerJoinedLobby`、`lobbyPlayerMoved`、`battleStart`、`gameStart`、`playerMoved`、`bulletFired`、`playerHit`、`gameOver`、`gameRestart`

添加新消息类型时，请同时更新客户端和服务端的处理逻辑。

## UI 注意事项
- 覆盖层界面位于 `public/index.html`；通过 `public/js/ui.js` 中的 `showScreen` 切换显示。
- 大厅渲染使用 `public/js/game-lobby.js` 中的自定义逻辑，每帧执行；避免在绘制循环中执行耗时操作。
- 如果添加新的 UI 控件，请同时更新 HTML 和 CSS，并在 `public/js/main.js` 或 `public/js/ui.js` 中绑定事件。

## 验证测试
- 目前没有自动化测试。修改后请运行 `npm start` 并手动进行冒烟测试：
  - 登录流程
  - 进入大厅并移动
  - 邀请并开始战斗
  - 射击/命中/游戏结束
  - 商店购买（如有涉及）
