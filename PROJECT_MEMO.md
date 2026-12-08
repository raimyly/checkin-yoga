# 项目工程备忘录 · PROJECT_MEMO.md

> 配套：PRD.md（产品）、PLAN.md（第一版执行清单）、V2_ROADMAP.md（第二版路线图）
> 作用：给接手开发的人（或未来的我自己）快速回忆「这个项目到底做了哪些技术约定、哪些坑踩过、为什么代码要这样写」。
>
> **当前版本：V2（Node.js + Express + SQLite 后端 + token 鉴权）**
> V1（localStorage 单文件版）已于 2026-12 弃用，本文件中所有"历史参考"条目均来自 V1 遗留，V2 不一定有这些 bug。

---

## 1. 目录与文件职责

### 1.1 后端 `server/`（Express + SQLite）

| 文件 | 职责 | 改动注意 |
|---|---|---|
| `server.js` | Express 入口。注册路由、静态文件、SPA fallback、启动 banner（含 admin 默认账号提示） | 启动时会在 `data/yoga.db` 旁打印默认管理员 `admin / 123456` |
| `db.js` | SQLite 初始化 + 建表 + 预设 admin 账号。WAL 模式 + 外键 + 索引 | 用 `better-sqlite3`（同步 API）。所有表都 `CREATE TABLE IF NOT EXISTS`，幂等；改 schema 必须加新 migration，不能改老列 |
| `middleware.js` | 鉴权三件套：`requireAuth`（登录）、`requireTeacher`（老师或 admin）、`requireAdmin`。token 存内存 Map | **server 重启 = 所有 token 清空 = 所有人掉线**。前端收到 401 会自动清 localStorage + 跳登录 |
| `routes/auth.js` | 注册（teacher 限 1、无 admin 自助注册）、登录、登出、改密码、改昵称（`PUT /nickname`）、/me、/teacher-count | teacher 名额硬编码 1，加老师名额要改 `auth.js:45` 的判断 |
| `routes/admin.js` | 用户管理：列表、重置密码、禁用/启用、删除（级联删 plans/checkins/comments） | 所有 admin 路由叠加 `requireAuth + requireAdmin` 两层中间件 |
| `routes/plans.js` | 计划 CRUD。GET 按角色过滤（student 只看自己）；DELETE 级联删（SQLite `ON DELETE CASCADE`） | 所有 SELECT JOIN users 必须用 `COALESCE(u.nickname, u.username) AS user_name`，见 §8 |
| `routes/checkins.js` | 打卡创建/查询/修改/删除。**PUT/DELETE 必须先校验 `row.user_id === req.user.id`**（owner check）。含防重复打卡 | V2 新增 PUT 和 DELETE（V1 没有）。COALESCE nickname |
| `routes/comments.js` | 点评创建/查询/修改/删除。点赞防重复（同 date+planId+student+content='👍' 唯一） | COALESCE student + teacher 双 nickname |

### 1.2 前端（原生 JS + hash 路由，`index.html?v=N` 手动加载）

| 文件 | 职责 | 改动注意 |
|---|---|---|
| `index.html` | 入口。`<script>` 按 **state → storage → schedule → router → views → app** 顺序加载。`?v=N` 防缓存，每次发布必须自增 | 新增脚本必须插到 `app.js` 之前 |
| `css/style.css` | **唯一样式文件**（~1100+ 行，无预处理器）。全局 class | 新增 class 先 grep 确认不重名 |
| `js/state.js` | 全局工具：toast、escapeHtml、media viewer、角色存取 | 跨 view 复用放这里 |
| `js/storage.js` | **数据层（V2 重构）**。fetch API + localStorage token + 内存缓存。读走缓存（同步），写走 fetch（async） | `_fetchJSON` 自动带 `Authorization: Bearer <token>`。**401 分流**：`/api/auth/login` 的 401 = 用户名/密码错误（抛 Error，不清缓存不跳页）；其他接口 401 = token 过期（清登录态 + 清缓存 + `_forceLogin()`） |
| `js/schedule.js` | 频率计算：`ymd` 日期格式化、`isActionDue` 判断某日是否应练 | 逻辑大量场景验证过，不要动 |
| `js/router.js` | 极简 hash 路由：`App.router.go(view, params)` | 新 view 必须在 `app.js` 注册分支 |
| `js/app.js` | 入口渲染。登录态 → 角色 × 路由 → 调哪个 view + `injectStudentBottomNav(currentTab)` 注入底部 nav。每次 render 自动清旧 nav + 去 body padding，避免 teacher/admin 页残留 | 新 view 加 if/else 分支；学员一级入口页必须加 `injectStudentBottomNav('xxx')` 并传 tab 名，二级详情页**不要**传 |
| `js/views/studentHome.js` | 学员主页：计划卡片 + 打卡日历（折叠/展开） + 新点评横幅 | 底部 nav **显示**（`injectStudentBottomNav('home')`） |
| `js/views/studentProfile.js` | 学员 "我的"：墨绿渐变资料卡 + 修改昵称 / 修改密码 / 退出登录 | 改昵称走 `PUT /api/auth/nickname`（后端 auth.js），改密码复用 `openChangePasswordModal` |
| `js/views/teacherHome.js` | 老师主页 3 tab（今日/全部/我的评论）+ 筛选栏 + **一键点赞按钮（含自动检测已点赞状态）** + **打卡卡片可点击跳转详情** + 评论区气泡 | 卡片级 click 和按钮级 click 事件冒泡处理——见 §4 Bug V2-2 |
| `js/views/teacherReview.js` | 老师写/修改点评。`fromTab` 控制提交后回哪个 tab | 提交时替换同三维匹配的文字点评（不是点赞） |
| `js/views/actionCheckin.js` | 学员单动作打卡。含 skip 分支 + **修改/删除打卡入口（V2 新增）** | **所有函数定义必须在任何 `return` 之前**（V1 踩过） |
| `js/views/todayCheckin.js` | 学员今日打卡（按计划分组 + 老师点评气泡 + 跳转高亮） | — |
| `js/views/studentComments.js` | 学员端老师点评列表（独立页，底部入口「💬 老师点评」） | — |
| `js/views/createPlan.js` | 创建/修改计划。planId 存在时进入编辑模式（保留原 action id） | 编辑模式只给**新增**动作分配新 id，原有不动（V1 Bug #4） |
| `js/views/adminPanel.js` | 管理员面板（V2 新增）：用户列表 + 重置密码 + 禁用/删除 | — |

---

## 2. 命名规范

### 2.1 ID
V2 所有表用 `INTEGER PRIMARY KEY AUTOINCREMENT`，后端返回给前端前 `.toString()` 转成字符串。

| 类型 | 后端 DB | 前端 API 返回 | 前端缓存 |
|---|---|---|---|
| plan.id | 整数自增 | `"3"` | string |
| checkin.id | 整数自增 | `"42"` | string |
| comment.id | 整数自增 | `"108"` | string |
| user.id | 整数自增 | `"2"` | string |
| action.id | **存 JSON 里的字符串** | `"a_1"` | string（前端生成，`createPlan` 时 `'a_' + Date.now() + '_' + N`） |

> **注意**：action.id 不是 DB 自增，因为存在 `plans.actions` JSON 数组里。前端 createPlan 时生成，结构类似 `{id: 'a_1', desc: '下犬式', frequency: {type: 'daily'}}`。

### 2.2 日期/时间
- 业务日期 **YYYY-MM-DD** 字符串，用 `App.schedule.ymd(dateObj)` 格式
- 时间戳 **毫秒整数**（`Date.now()`）
- 周期/频率判断只看日期，不看时分秒

### 2.3 角色
- 存储值：`'student'` / `'teacher'` / `'admin'`（全英文）
- UI 显示：中文只在展示层出现
- 登录前路由到 `#login`，不是切角色（V1 的标题 5 连击切角色已移除）

---

## 3. UI 规范（CSS class）

> 产品层级见 PRD §4。这里只写代码对应。

| 层级 | 代码 class | 视觉 |
|---|---|---|
| 一级块（日期/学员） | `.level1-block` | 米灰底 `#f4f1ea`，暖灰边框 `#e6e2da`，圆角 10px |
| 一级标题 | `.level1-title` | 左边粗墨绿竖条 `#6b8f71`（3px），加粗 16px |
| 二级块（计划/学员） | `.level2-block` | 米灰底 `#f4f1ea`，圆角 10px，padding 12px；V2 加 `.clickable-block` 可点击效果 |
| `.calendar-wrap` → `.cal-scroll` → `.calendar-grid` → `.cal-day.cal-done` | 学员首页打卡日历容器链。折叠态：`.cal-scroll` 限高 112px + `.cal-fade` 渐隐遮罩（opacity 0.4）+ `.cal-toggle-btn` 展开/收起按钮；展开态：`.cal-scroll.cal-expanded` 无高限 |
| `.cal-plan-tag` | 日期方块里的计划名标签：9px、截断 4 字、灰背景小胶囊 |
| `.cal-today` | 今日高亮：墨绿 `1px solid #6b8f71` 边框 |
| `.bottom-nav` / `.bottom-nav-item` / `.bottom-nav-icon` | 学员端底部导航（fixed bottom 58px、4 列 flex）。`.nav-active` 墨绿 `#6b8f71`，否则灰；**只有一级入口页显示**（studentHome / todayCheckin / studentComments / studentProfile），二级详情页（actionCheckin / createPlan）和老师端不显示。body 需加 `has-bottom-nav` class 给 58px 底部 padding |
| `.profile-card` / `.profile-row` / `.profile-list` | "我的"页面：墨绿渐变卡片（`linear-gradient 135deg #6b8f71→#8cae91`）+ 白底设置列表，`.profile-row` 末尾箭头 `›` |
| 二级标题 | `.level2-title` | 浅绿竖条 `#a8c4ad`，14px |
| 动作卡片 | `.checkin-item` / `.action-item` | 白底圆角边框（边框 `#e6e2da`） |
| 动作编号 | `.action-no` | 墨绿 `#6b8f71` 色底白字圆角 |
| 评论区 | `.comment-area` + `.comment-row` + `.comment-avatar` + `.comment-bubble` | 气泡 `#f4f8f4`，头像圆形墨绿 `#6b8f71` + "师" |
| 横幅 | `.banner` + `.banner-title` + `.banner-list` + `.banner-item` | 橙色渐变 + 呼吸动画 |
| 筛选栏 | `.filter-bar` + `.filter-item` + `.filter-select-label` + `.filter-select` | 居中 |
| 一键点赞 | `.quick-like-all-btn` | 暖金渐变（`#c9a96e→#d4b476`）按钮；已全部点赞 → `.done` 类（灰色 + disabled） |
| 可点击卡片 | `.clickable-block` | hover 阴影 + 暖灰边框（teacherHome 的 plan block 可点跳转详情） |
| 闪烁高亮 | `.highlight-flash` | 暖金 `#b3924e` 边框闪烁 1.5s |

> **2026-12-09 主题色重构**：旧蓝色系（`#4a90d9`）已全部替换为墨绿系（`#6b8f71`）。
> 主题色常量：主色 `#6b8f71`（墨绿）、强调色 `#c9a96e`（暖金）、背景 `#f0ede7`（米白）、暖灰边框 `#e6e2da`。
> 新增全局 body 背景 SVG 远山（墨绿色 opacity 0.08），新增登录页 `.brand-title` class（36px/800/letter-spacing 6px）。

**新增元素优先套已有 class，不要重写一套。**

---

## 4. 关键 Bug

### V1 历史参考（V2 不一定有，但思路有用）

| # | Bug | 根因 | 修复策略 |
|---|---|---|---|
| V1-1 ★★★ | 点评在 AA/BB 系列串扰 | comments 表只按 date+user 匹配，缺 planId | V2 的 comments 表 `plan_id` 必填 + 联合索引 `idx_comments_match(date, plan_id, student_user_id)` |
| V1-2 | 点赞被写点评覆盖 | 点赞和文字点评存同一条记录 | V2 继续：点赞 `content='👍'`，文字独立。后端防重复点赞（同 date+planId+student+content='👍' 唯一） |
| V1-3 | skip 分支 return 后函数未定义 | `actionCheckin.js` 里函数赋值写在 return 之后 | 所有 `App.views._xxx = function()` 必须写在任何 return 之前（仍是铁律） |
| V1-4 | 修改计划后老打卡关联丢失 | 编辑模式把所有 action 重新分配 id | V2 仍然：编辑模式只给新增动作分配新 id，原动作保留原 id |
| V1-5 | 删除计划不清理打卡 | 前端级联删除忘写 | V2 用 SQLite `ON DELETE CASCADE`（plans.checkins.comments 都加了），后端自动级联 |

### V2 发现的真实 Bug（已修复，但写类似代码要避开）

| # | Bug | 根因 | 修复 | 教训 |
|---|---|---|---|---|
| V2-1 ★★★ | SQL 查用户名没返回 nickname | `SELECT u.username AS user_name` — 后端只拿 username，nickname 字段浪费 | **所有 JOIN users 的 SELECT 必须写 `COALESCE(u.nickname, u.username) AS xxx_name`** | 改显示名要从 SQL SELECT 改起，前端改没用 |
| V2-2 ★★★ | 卡片点击 + 按钮点击冲突 | `.level2-block` 加了 onclick 跳转详情，但内部 `.btn-group`（点赞/点评）没 `stopPropagation()`，点点赞同时触发跳转 | 在容器 div（`.btn-group`、`.comment-area`）上加 `onclick="event.stopPropagation()"` | **给容器加 stopPropagation，不给每个按钮单独加**——新按钮不会漏 |
| V2-3 ★★ | 一键点赞按钮初始状态不准 | `_quickLikeAll` 只在点击后调 `_setQuickLikeBtnDone()`，初始渲染时从没检测过"是否已全部点赞" | 新增 `_countUnliked(tab)` 辅助函数，`_renderFilterBar` 渲染时就检查，0 个未点赞直接渲染 disabled 的 `.done` 按钮 | 批量操作按钮的状态检测：既在操作后检查，也在渲染时检查 |
| V2-4 ★ | Server 重启后所有人 401 | token 存内存 Map，不持久化 | `storage.js._fetchJSON` 统一处理 401 → 清 token + 清缓存 + 跳登录页 | 这是预期行为，不是 bug，但前端必须有自动恢复逻辑 |
| V2-5 ★★★ | Banner 跳转白跳：学员新点评 banner 点击后跳 todayCheckin 但今日未打卡时目标 DOM 不存在 | `_studentJumpToPlan(planId)` 写 `App.state.pendingJumpBlock = 's-plan-'+planId`，todayCheckin render 末尾用 `document.getElementById(blockId)` 找——但 todayCheckin 只渲染"今日有打卡"的计划块 | Banner 直接改跳 `studentComments`，绕开 todayCheckin 定位；删 `_studentJumpToPlan` 和 todayCheckin 里的 pendingJumpBlock 读代码 | **跳转定位逻辑必须先确认"目标页一定会渲染那个 DOM 元素"，不能假设**——尤其是按日期筛选的列表页 |
| V2-6 ★★★ | 登录失败点了没反应 + 用户名被清空 | `storage.js._fetchJSON` 把**所有** 401 都当成 token 过期，统一清缓存 + `_forceLogin()` —— 登录接口的 401 其实是"用户名或密码错误"，不是 token 问题 | 在 `_fetchJSON` 里判断 `url.includes('/api/auth/login')`，登录 401 单独 throw `Error('用户名或密码错误')`，不清缓存不跳页 | **401 分流**：同一 HTTP 状态码在不同接口里语义可能完全不同，不能一刀切处理 |

---

## 5. 数据层（V2：SQLite + 前端缓存）

### 5.1 数据库 Schema（`server/db.js`）

四张表，全部 `CREATE TABLE IF NOT EXISTS`，服务启动时幂等执行：

```sql
users:    id INTEGER PK AUTOINCREMENT | username TEXT UNIQUE | password_hash TEXT (bcrypt) | nickname TEXT | role TEXT CHECK('admin'|'teacher'|'student') | disabled INTEGER DEFAULT 0 | created_at INTEGER
plans:    id PK | user_id FK→users ON DELETE CASCADE | name | actions TEXT(JSON) | period_count | period_unit | status CHECK(...) | started_at | created_at
checkins: id PK | plan_id FK→plans ON DELETE CASCADE | plan_name | action_id TEXT | action_desc TEXT | duration_minutes | media_url TEXT(DataURL 或 NULL) | date TEXT 'YYYY-MM-DD' | user_id FK→users ON DELETE CASCADE | created_at
comments: id PK | date TEXT | plan_id FK→plans ON DELETE CASCADE | plan_name | student_user_id FK→users ON DELETE CASCADE | teacher_user_id FK→users ON DELETE SET NULL | content TEXT | created_at
```

关键索引：
- `idx_plans_user`、`idx_checkins_user_date`、`idx_checkins_plan`、`idx_checkins_action_date`
- **`idx_comments_match(date, plan_id, student_user_id)`** — 三维匹配（V1 Bug #1 的后端级防御）

SQLite 开启 `journal_mode = WAL` + `foreign_keys = ON`。

### 5.2 预设数据

- `ensureAdmin()` 启动时检查，admin 不存在则创建（`admin / 123456`，nickname="管理员"）
- teacher 名额硬性 1 人（`auth.js:45`）

### 5.3 前端缓存机制

`storage.js` 维护三份内存数组 `cache.plans / checkins / comments`。
- `initCache()` 登录成功后一次性 fetch 三份数据填充缓存
- **读操作**全部同步返回缓存（`getAllPlans()`、`getAllCheckins()` 等）
- **写操作**全部 `async`：fetch → 后端返回 → 更新缓存 → 返回
- 所有 fetch 统一走 `_fetchJSON()`，自动带 token、401 自动恢复

### 5.4 schema 变更怎么加

V2 用 `db.exec()` 硬编码建表，加新 migration 就直接在 `db.js` 追加一个块：

```javascript
// 新增字段示例（每次升级版本加一个块，带版本标记）
const v1 = db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('checkins') WHERE name='media_url'").get().n;
if (!v1) db.exec("ALTER TABLE checkins ADD COLUMN media_url TEXT");
```

**不要直接改已有的 CREATE TABLE 语句**——会把新老用户都搞挂。

---

## 6. 测试常用操作

| 操作 | 方法 |
|---|---|
| 清全部数据重来 | `npm run dev` 重启 server 即可。SQLite 数据还在，但 token 清空 → 所有人需重新登录。要彻底清 DB：删 `data/yoga.db`（gitignored），重启后重新建表 |
| 查 DB 里当前数据 | `node -e "const s=require('better-sqlite3');const db=s('data/yoga.db');console.log(db.prepare('SELECT * FROM users').all())"` |
| admin 登录 | `admin / 123456`（启动 banner 也会打印） |
| server 健康检查 | `curl http://localhost:3000/api/health` |
| 跨设备测试 | server 监听 `0.0.0.0:3000`，手机访问 `http://<电脑局域网IP>:3000` |
| 快速造数据 | 注册 teacher（限 1 个名额）+ 2 个 student → student 端打 3-5 个卡 → teacher 端筛选/点赞/点评 |
| 切角色 | 退出登录重新注册（V1 的"标题 5 连击切角色"已移除） |

**坑提醒**：
- PowerShell 写中文到 SQLite 会存成 `??`（编码污染）。查/改中文必须用 Node.js 脚本
- `curl` 在 PowerShell 是 `Invoke-WebRequest` 别名，要用 `Invoke-RestMethod -UseBasicParsing` 或 node fetch 脚本
- SQLite action_id 读出来是数字（比如 `1.0` float），前端期望字符串 `"a_1"`。用 API 绕过前端造计划时必须写完整结构：`{id:'a_N', desc:'...', frequency:{type:'daily'}}`，actionId 不能用数字
- **今日日期 ≠ 测试数据日期**。测试数据可能在 2026-12-04，但今天是 2026-12-05。teacher 端"今日打卡"会空，切"全部打卡" tab 才能看到

---

## 7. 移动端适配

- `position: sticky` 的 header 加 `z-index: 10`
- iPhone X+ 刘海屏用 `env(safe-area-inset-top/bottom)`
- `<input type="file" capture="environment">` 调后置摄像头
- iOS Safari 视频要 `playsinline` 才内联
- 300ms 点击延迟：meta `user-scalable=no` + 全局 `-webkit-tap-highlight-color: transparent`
- 长按菜单：关键元素加 `-webkit-touch-callout: none`

---

## 8. 维护原则

1. **storage.js 是数据唯一入口**（V2 改为 fetch 层，但原则不变——view 不能直接操作 localStorage 或 fetch）
2. **COALESCE nickname 原则**：所有 JOIN users 的 SQL SELECT，显示名一律 `COALESCE(nickname, username) AS xxx_name`。不要只写 `u.username AS xxx_name`
3. **事件冒泡：给容器加 stopPropagation，不给每个按钮单独加**——`.btn-group`、`.comment-area`、`.level2-block` 这种容器，新按钮不会漏
4. **token 存在内存 Map**——server 重启 = 全掉线，不要指望持久化（V2 §9 TODO #2 是这个）
5. **cache bust**：`index.html` 里所有 `?v=N` 必须统一自增，哪怕只改一个 CSS 也得加
6. **改频率/周期前先确认需求**：`schedule.js` 条件分支背后都有产品规则
7. **Owner check 不省**：PUT/DELETE checkin/comment 前必须先查 owner，再比对 `row.user_id === req.user.id`
8. **底部 nav 显隐规则**：学员一级入口页（studentHome / todayCheckin / studentComments / studentProfile）才 `injectStudentBottomNav(tab)`；二级详情页（actionCheckin / createPlan / teacherReview）和 teacher/admin 端**不要调**——nav 注入和 view 渲染解耦，app.js 每次 render 会自动清旧 nav

---

## 9. 后续备选（TODO Backlog）

| # | 功能 | 备注 |
|---|---|---|
| 1 | **Admin 首页统计卡片** | 后端加 `GET /api/admin/stats` 聚合接口，adminPanel 顶部加 3 张小卡片（学员/老师/今日打卡数） |
| 2 | Token 持久化 | 现在内存 Map，server 重启全掉线。方案 A：SQLite token 表；方案 B：JWT（无状态，多进程友好） |
| 3 | Token 有效期 + refresh | 永不过期 → 加 TTL（如 7 天）+ refresh 机制 |
| 4 | 登录防暴力破解 | 同 IP + 同用户名 5 次锁定 5 分钟 |
| 5 | CORS 收紧 | 现在 `cors()` 全开，部署时指定白名单 |
| 6 | 媒体文件迁移 | 现在 DataURL base64 存 SQLite，量大了改对象存储（COS/OSS），checkins.media_url 列换成 URL |
| 7 | Toast 全局组件 | `App.state.setToast` 已有但 views 没统一渲染，可挂 body |
| 8 | 数据备份导出 | admin 加"下载 yoga.db"按钮 |
| 9 | 计划状态自动流转 | 现在 status 手动改 not_started→active→done，可以按 startedAt + period_count 自动计算 |

---

## 10. 版本历史（V2 相关）

| 日期 | 事件 |
|---|---|
| 2026-12 | V1 localStorage 版弃用，迁移到 V2 Node.js + Express + SQLite |
| 2026-12-04 | feature-checkin-enhancements 合并：学员可修改/删除自己的打卡 + 老师一键点赞按钮 + 查看详情入口 |
| 2026-12-04 | feature-teacher-ui-polish 合并：打卡卡片可点击跳转详情 + 一键点赞按钮乐观更新 + 灰色 done 状态 |
| 2026-12-05 | feature-nickname-display 合并：后端 20 处 SQL 改 `COALESCE(nickname, username)`，所有列表显示昵称而非用户名 |
| 2026-12-05 | feature-quicklike-auto-detect 合并：一键点赞按钮初始渲染就检测已点赞状态，已全部点赞直接显示 disabled 的 done 按钮 |
| 2026-12-06 | banner 跳转修复：学生新点评 banner 从"跳 todayCheckin 找计划块"改为直接跳 `studentComments`，解决"今日未打卡时 banner 点了白跳"；删除死代码 `_studentJumpToPlan` + `App.state.pendingJumpBlock`（todayCheckin.js） |
| 2026-12-06 | feature-checkin-calendar 合并：学员首页新增打卡日历。特性：按月展示 + 左右箭头切月 + 折叠态默认（星期头 + 2 行日期，约 112px 高）+ 展开态全月 + 底部渐隐遮罩（0.4 不透明度）+ 已打卡日期绿底 + 日期数字下方显示截断（4 字）后的计划名标签 + 今日蓝框高亮 + sessionStorage 持久化月份和展开状态 |
| 2026-12-06 | feature-bottom-nav-student 合并：学员端底部导航栏（4 tab：🏠首页 / 📋今日打卡 / 💬老师点评 / 👤我的）。只有一级入口页显示（studentHome / todayCheckin / studentComments / studentProfile）；二级详情页（actionCheckin / createPlan / teacher 端）**不**显示。header 右上角"改密"按钮移除（入口统一到"我的"）。新增后端接口 `PUT /api/auth/nickname` + 前端 `App.storage.updateCurrentUserNickname()`。新增 view `studentProfile.js`（蓝色渐变资料卡 + 改昵称 / 改密码 / 退出） |
| 2026-12-09 | **森系疗愈风 UI 重构 + 登录 401 bug 修复**：全局主题从蓝色系（`#4a90d9`）替换为墨绿系（`#6b8f71`），强调色暖金（`#c9a96e`），米白背景加 SVG 远山装饰；登录页标题改 `.brand-title` 样式，副标题改为「每天一点点，遇见更好的自己」；修复 `storage.js` 401 分流逻辑（登录接口 401 = 用户名密码错误，其他 401 = token 过期）；新增阿里云轻量应用服务器部署（47.117.97.96:3000），better-sqlite3 降级到 11.7.0 兼容 Node 20 |
