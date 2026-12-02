# 运动打卡 · 第二版交接路线图（V2_ROADMAP）

> 目的：无缝衔接第一版（纯前端 localStorage 演示）到第二版及以后的正式版本。
> 配套阅读：PRD.md（产品功能记录）、PLAN.md（第一版执行清单）、PROJECT_MEMO.md（工程约定）

---

## 1. 第一版架构总览

```
纯前端 SPA（HTML + CSS + 原生 JS，无构建工具）
├─ index.html                     入口（加载全部脚本，版本号防缓存）
├─ css/style.css                  全部样式（含移动端适配）
└─ js/
   ├─ state.js                    全局状态：角色读写、Toast、媒体查看器、escapeHtml
   ├─ storage.js                  数据层：三个 localStorage 表 + 工具函数 + 数据迁移
   ├─ schedule.js                 日程计算：频率 → 某日是否 due
   ├─ router.js                   路由：hash 模拟 SPA 跳转 + getParams()
   ├─ app.js                      入口：按角色 + 路由渲染视图 + 隐藏角色切换入口
   └─ views/
      ├─ studentHome.js           学员主页：计划列表 + 修改/删除 + 新点评横幅 + 老师点评入口
      ├─ teacherHome.js           老师主页：3 tab + 筛选栏 + 新打卡横幅 + 评论区 + 点赞/写点评
      ├─ createPlan.js            创建/修改打卡计划
      ├─ todayCheckin.js          学员今日打卡（按计划分组 + 内联老师点评）
      ├─ actionCheckin.js         学员单动作打卡（含 skip 强制打卡入口）
      ├─ studentComments.js       学员端老师点评列表（独立页）
      └─ teacherReview.js         老师写/修改点评（含 fromTab 回到来源页）
```

**关键说明**：没有构建工具、没有 npm、没有框架。任何现代浏览器直接打开 index.html 或起个静态服务器即可运行。

---

## 2. 第一版数据模型（localStorage 三张表 → 第二版数据库表蓝本）

三张表的字段已经设计好，第二版数据库可以直接一一对应映射，避免重命名造成迁移 bug。

### 2.1 `plans` 表（计划 / 目标系列）

| 字段名 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | string | 是 | 主键，格式 `p_时间戳_随机` |
| name | string | 是 | 目标名称（如"锻炼核心"） |
| actions | array | 是 | 动作列表，见 2.1.1 |
| periodCount | number | 是 | 周期数字 |
| periodUnit | string | 是 | 周期单位：`week` / `month` / `year` / `unlimited` |
| status | string | 是 | `not_started` 未开始 / `active` 进行中 / `done` 已完成 |
| startedAt | number | 否 | 点击"开始打卡"的时间戳（周期起算日），仅 `active/done` 有 |
| user | string | 是 | 所属学员用户名，第一版固定 "学员"，第二版换成 userId |
| createdAt | number | 是 | 创建时间戳 |

#### 2.1.1 `plan.actions[]` 动作子项（嵌入数组，不是独立表）

| 字段名 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | string | 是 | 主键，格式 `a_时间戳_随机` |
| desc | string | 是 | 动作文字描述 |
| mediaDataUrl | string | 否 | 参考图/视频 DataURL；第二版建议换成文件存储 URL |
| frequency.type | string | 是 | `daily` 每天 / `weekly_n` 每周 N 次 / `fixed_weekday` 固定周几 / `every_n_days` 每隔 N 天 |
| frequency.value | number/array | 是 | type=weekly_n/every_n_days 时为 number；type=fixed_weekday 时为 [0..6] 数组 |

### 2.2 `checkins` 表（学员动作打卡记录）

| 字段名 | 类型 | 必填 | 第二版建议新增 | 说明 |
|---|---|---|---|---|
| id | string | 是 | | 主键 `c_时间戳_随机` |
| planId | string | 是 | | 关联 plans.id |
| planName | string | 是 | | 冗余，便于列表显示 |
| actionId | string | 是 | | 关联 plans.actions[].id |
| actionDesc | string | 是 | | 冗余，便于列表显示 |
| durationMinutes | number | 是 | | 练习分钟数 |
| mediaDataUrl | string | 否 | → 换成 `mediaUrl` + OSS | 打卡上传的图/视频 DataURL |
| date | string | 是 | | YYYY-MM-DD，业务日期（非 createdAt） |
| user | string | 是 | → 改为 `userId` | 所属学员用户名 |
| createdAt | number | 是 | | 提交时间戳 |

### 2.3 `comments` 表（老师点评 + 点赞都走这张）

| 字段名 | 类型 | 必填 | 第二版建议新增 | 说明 |
|---|---|---|---|---|
| id | string | 是 | | 主键 `cm_时间戳_随机` / 点赞是 `cm_like_时间戳_随机` |
| date | string | 是 | | YYYY-MM-DD，点评对应的打卡日期 |
| planId | string | 是 | | 关联 plans.id，按系列隔离的核心字段 |
| planName | string | 是 | | 冗余 |
| user | string | 是 | → 改为 `studentUserId` | 被点评的学员用户名 |
| teacherUserId | string | 否 | **✅ 新增** | 第二版多老师时必须有，第一版只有一位老师所以没存 |
| content | string | 是 | | `👍` 表示点赞；其他字符串 = 文字点评 |
| createdAt | number | 是 | | 提交时间戳，用于排序 |

**第二版必填索引**：`(date, planId, studentUserId)` 用于匹配"同日期同系列同学员"。

### 2.4 第一版额外用到的 localStorage 键（非表，第二版看情况保留）

| 键 | 说明 | 第二版处理建议 |
|---|---|---|
| `role` | 当前角色 `student` / `teacher` | 登录后从后端拉，移除本地 |
| `username` | 当前登录用户名，第一版固定 "学员" | 登录后返回 userId，移除本地 |
| `user_migrated_v1` | 第一版 user 字段 "我"→"学员" 的迁移标记 | 数据库迁移脚本里处理，不再需要 |
| `lastSeenCheckinTs` | 老师端"已看到的最后一条打卡时间戳" | 第二版建议加 teacher 维度的已读表 |
| `studentLastSeenCommentTs` | 学员端"已看到的最后一条点评时间戳" | 第二版建议加 student 维度的已读表 |

---

## 3. 第一版临时方案清单（第二版必须替换 / 清理）

每一条都是"第一版为了演示能跑做的妥协"，第二版做对应的项时按顺序替换。

### 3.1 存储层（最高优先级）

| 第一版做法 | 问题 | 第二版替换 |
|---|---|---|
| 所有数据写浏览器 localStorage | 老师和学员数据不互通、换设备丢失、容量有限 | Node.js/Go/Java 后端 + 真实数据库（MySQL / PostgreSQL），三张表结构按 §2 直接映射 |
| 图片/视频存 DataURL（base64 嵌 localStorage） | 大文件（视频）直接超 localStorage 配额、加载慢、无法 CDN 加速 | 文件对象存储（阿里云 OSS / 腾讯云 COS / 七牛云），表中存 URL 字符串 |
| 用户名固定 "学员" | 只能一个人用 | 注册登录体系，返回 userId |

### 3.2 通知层

| 第一版做法 | 问题 | 第二版替换 |
|---|---|---|
| 老师端 setInterval 3 秒轮询 localStorage | 只能检测同一浏览器的变化，跨设备无效 | 后端 WebSocket（Socket.io / ws）推送新打卡；或至少改成长轮询后端接口 |
| 学员端 setInterval 2.5 秒轮询 localStorage | 同上 | 后端 WebSocket 推送新点评；若做微信小程序则可结合订阅消息 |
| 点击横幅跳转后只滚到当前 DOM 元素 | 跨设备没问题，保留 |

### 3.3 测试工具（上线前必须移除）

| 第一版做法 | 第二版处理 |
|---|---|
| 页面标题 1.5 秒内点击 5 次 → 切换角色 | ❌ **生产必须移除**，改由用户登出 + 重新登录控制身份 |
| `user_migrated_v1` 迁移逻辑 | 数据库迁移脚本跑完后可从 storage.js 删除 |

### 3.4 前端工程层（可逐步做）

| 第一版做法 | 第二版替换 |
|---|---|
| 单文件多全局变量 + 内联 onclick 字符串 | 迁移到 Vite + Vue/React 组件化；用 TypeScript 类型定义和 §2 的字段完全对应，避免拼写错 |
| CSS 单文件 1000+ 行 | CSS Module / UnoCSS / Tailwind + 组件级样式 |
| 无构建工具、无压缩 | Vite build 产出压缩包，减小首屏加载 |
| index.html 手动加 `?v=N` 防缓存 | 构建工具自动 hash 文件名 |

### 3.5 路由层

| 第一版做法 | 第二版说明 |
|---|---|
| `App.router.current` + `App.router.params` 纯内存 hash 路由 | 保留同样的路径设计即可；Vue Router / React Router 一一映射：`studentHome` → `/student/home`、`teacherHome` → `/teacher/home?tab=today`、`createPlan` → `/plan/new` + `/plan/:id/edit`、`todayCheckin` → `/student/today`、`actionCheckin` → `/student/checkin/:actionId`、`studentComments` → `/student/comments`、`teacherReview` → `/teacher/review/:date/:planId/:studentUserId` |

---

## 4. 第二版功能拆分优先级（建议按批次验收）

> 每一批次都要做到「能端到端演示」，不要做一个大的再合并。

### 批次 1：数据持久化 + 登录（最基础，必须先做）

1. **后端**：数据库建三张表（plans / checkins / comments），字段严格按 §2
2. **后端**：注册接口、登录接口（JWT 或 session）；支持学员 + 老师两种身份
3. **后端**：5 组基础 CRUD 接口
   - 计划 `POST /plans` / `GET /plans` / `PATCH /plans/:id` / `DELETE /plans/:id`
   - 打卡 `POST /checkins` / `GET /checkins?date=&userId=`
   - 点评 `POST /comments` / `GET /comments?date=&planId=&studentUserId=` / `PATCH /comments/:id` / `DELETE /comments/:id`
   - 上传文件接口 `POST /upload`（签名直传对象存储），返回 URL
4. **前端**：把 `js/storage.js` 里每个函数替换成 `fetch` 调后端接口（注意 comments 的 `studentUserId` / `teacherUserId` 字段第一版没传，前端要传）
5. **前端**：移除隐藏角色切换入口

**验收标准**：A 手机（学员）和 B 手机（老师）各自登录后，A 打一条卡 → B 立即在"今日打卡"看到，B 点评 → A 立即看到。

### 批次 2：实时通知（替换轮询）

1. **后端**：WebSocket 接入，两个事件：
   - `checkin:new`：学员提交打卡后推送给所属老师
   - `comment:new`：老师点评/点赞后推送给对应学员
2. **前端**：把 setInterval 改为订阅 WebSocket，收到事件弹横幅（横幅 UI、滚动高亮、点击跳转逻辑**全部保留**，只改触发方式）
3. 可选：做微信小程序时把 WebSocket 换成小程序订阅消息

### 批次 3：数据统计（PRD 「第一版不做」项）

1. 学员端：连续打卡天数、本周已完成次数、周期内完成率饼图
2. 老师端：班级（或全部学员）本周完成情况汇总表
3. 后端：统计聚合接口（避免前端全量拉数据自己算）

### 批次 4：微信小程序 / APP 转原生（按当初的约定）

1. **微信小程序**（优先级较高）：
   - 项目结构 `pages/` 对应 V1 每个 view 文件
   - UI 层级规范（PRD §4）**严格保留**，WXML 套同样的 class
   - `wx.chooseMedia` 替代 `<input type="file">` 上传
   - 身份：微信登录 + 后端绑定账号
2. **原生 APP**（优先级低）：
   - Capacitor 壳包住现有 H5（最快，1 天出 apk）
   - 或 uni-app / Flutter 重写

### 批次 5：后台管理（PRD 「第一版不做」项）

1. 管理员改角色、禁用账号
2. 老师和学员的账号管理（绑定/解绑）
3. 数据导出 Excel

---

## 5. 第一版可原封不动保留的资产

下面这些代码设计经过验证稳定，第二版不要重写逻辑，最多只换触发方式或数据来源：

- `js/schedule.js` 的 `isActionDue(plan, action, today)` — 日程计算逻辑，经过多场景验证，直接拷
- 媒体查看器 `js/state.js` 的 `openMediaViewer / closeMediaViewer` — 滚轮 + 双指 + 拖动 + 双击逻辑，封装完善，直接用
- CSS 的 `.level1-block / .level2-title / .level1-title` 体系 — 对应 UI 层级规范，第二版所有页面套同样 class 名
- `.highlight-flash` 滚动 + 1.5 秒橙色闪烁的视觉反馈
- `.banner` 横幅样式、筛选栏 `.filter-bar` 居中布局
- PLAN.md 里步骤 1~10 的验证路径 — 第二版每批次验收时直接复用作为回归测试清单

---

## 6. 第二版开工前的检查清单（防止踩坑）

- [ ] 后端建表时，comments.planId **必填且加索引**（第一版 AA/BB 串扰 bug 就是因为最初没按 planId 匹配）
- [ ] 后端 comments 表存 `teacherUserId`（第一版只有一位老师所以没存，第二版必填）
- [ ] 上传文件走对象存储而不是 base64 存数据库（第一版媒体存 DataURL 只够 demo，视频秒爆）
- [ ] 前端把 `App.storage.*` 的每个函数逐一替换为后端 API，不要跳过任何一个（否则会出现"新建的计划改不了"这类半 localStorage 半线上的问题）
- [ ] 移除隐藏角色切换入口（1.5 秒点击标题 5 次）
- [ ] 批次 1 完成后，清理 §2.4 的 localStorage 临时键
- [ ] 转微信小程序前，把所有 `document.getElementById / innerHTML` 去掉（小程序不允许 DOM 操作）
