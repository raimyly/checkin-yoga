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

## 标准工作流（每次改动都走，必须遵守）
**全程三次测试：① 分支本地 → ② 并入 main 后本地 → ③ push 后云端。前两次防脏提交，第三次是最终验收。**
**分工：Agent 负责 1/4/6/7/9，用户负责 3/8/10/11。**

1. **开分支（Agent）**：`git checkout -b feature-xxx`，分支仅本地，**不 push**。
2. **改代码 + bump cache**：前端任何改动同步 bump `index.html?v=N`。
3. **用户预览确认**：`node server/server.js` + `http://localhost:3000` 看效果。
4. **第 1 次测试（分支本地门）**：`npm test`。挂了 → 报失败项 → 回第 2 步；绿 → 继续。
5. **Agent commit**（在 feature 分支上，本地存档可撤销）。
6. **Agent 展示改动清单**：`git status --short` + `git diff --stat`，用户确认无误提交。
7. **合并（Agent）**：`git checkout main` → `git merge --no-ff feature-xxx`。
8. **第 2 次测试（main 本地门）**：在 main 上再跑 `npm test`，验证「合并动作」本身没出错。挂了 → 回第 2 步。
9. **Agent 提醒 push 并给出完整命令**（每次都教，**必须含 `cd` 完整路径**，用户可整段复制粘贴），用户执行：
   ```powershell
   cd "C:\Users\54773\AppData\Roaming\Trae CN\ModularData\ai-agent\work-mode-projects\6a6e0b3ca38154a31a4b6694"
   git push origin main
   ```
10. **第 3 次测试（云端最终验收）**：push 后 GitHub Actions 自动跑 `npm ci` + `npm test`（Node 20 = 线上环境）。云端环境与本地不同，以此为准。红了 → Agent 修复 → 回第 2 步。
11. **用户部署 + 线上验收**（CI 绿 ≠ 线上更新）：
   ```bash
   cd /var/www/yoga-checkin && git pull && pm2 restart yoga-checkin
   pm2 logs yoga-checkin --lines 5
   ```

- 本地 `npm test` 用 `DB_PATH=:memory:` 内存库，绝不碰真实 `data/yoga.db`
- 新增功能/路由时同步补 `test/*.test.js` 用例
- CI 配置在 `.github/workflows/ci.yml`，push/PR 到 main 自动跑
- **纯文档 / CI 配置改动**（只动 `.md` 或 `.github/`）可直接在 main 上 commit，无需开分支；动了业务代码/前端就必须走分支流程

## 平台差异
- **Windows PowerShell 5**：不支持 `&&`，命令一条一条执行；`curl` 是 `Invoke-WebRequest` 别名
- **git diff 用不了 `--no-pager`**，设 `$env:GIT_PAGER='cat'`
- SQLite 中文查询用 Node.js 脚本，不要用 PowerShell 直接写
