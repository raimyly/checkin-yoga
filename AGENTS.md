# 瑜伽打卡应用 · Agent 规则

## 项目定位
Node.js + Express + SQLite 的瑜伽训练打卡应用（V2）。前后端一体，原生 JS + hash 路由，无构建工具。服务端口 3000，线上服务器 Ubuntu 22.04。

## 怎么跑
```powershell
# 本地启动（Windows）
node server/server.js
# 访问 http://localhost:3000

# 线上部署（Ubuntu）
cd /var/www/yoga-checkin && git pull && pm2 restart yoga-checkin
```

## 技术栈与硬约束
- **Node.js** v20（服务器 v20.20.2）
- **better-sqlite3** 锁版本 `11.7.0` — **不要升到 12.x/13.x**，那些要求 Node ≥22
- **数据库**：SQLite，文件 `data/yoga.db`（gitignored），四张表 `plans / checkins / comments / users`
- **前端**：原生 JS + hash 路由，无构建工具。`index.html?v=N` 手动防缓存，**任何前端改动必须 bump cache 号**
- **主题色**：墨绿 `#6b8f71`（主色）、暖金 `#c9a96e`（强调色）、米白 `#f0ede7`（背景）。旧蓝色系 `#4a90d9` 已弃用
- **storage.js 401 分流**：登录接口 401 = 用户名密码错误（不清缓存不跳页），其他接口 401 = token 过期
- **server 重启** = token 内存 Map 清空 = 所有人掉线（预期行为）

## 目录与约定
- `server/` Express 后端，路由分文件：auth / admin / plans / checkins / comments
- `js/views/` 11 个 view 文件，原生 JS 拼 innerHTML
- `css/style.css` 唯一样式文件，约 1500 行
- schema 变更用 `db.exec()` 追加迁移块，**不能改已有 CREATE TABLE**
- JOIN users 的 SELECT 必须写 `COALESCE(nickname, username) AS xxx_name`
- 给容器加 `event.stopPropagation()`，不给每个按钮单独加
- commit 用 feature 分支，合并 main 用 `--no-ff`

## 部署流程（必须遵守）
1. 本地改代码 → 本地预览 `http://localhost:3000` → **用户确认**
2. commit + push（**push 由用户手动执行**，沙箱网络连不上 GitHub）
3. 服务器 `git pull && pm2 restart yoga-checkin`

## 平台差异
- **Windows PowerShell 5**：不支持 `&&`，命令一条一条执行；`curl` 是 `Invoke-WebRequest` 别名
- **git diff 用不了 `--no-pager`**，设 `$env:GIT_PAGER='cat'`
- SQLite 中文查询用 Node.js 脚本，不要用 PowerShell 直接写
