# 项目工程备忘录 · PROJECT_MEMO.md

> 配套：PRD.md（产品）、PLAN.md（第一版执行清单）、V2_ROADMAP.md（第二版路线图）
> 作用：给接手开发的人（或未来的我自己）快速回忆「这个项目到底做了哪些技术约定、哪些坑踩过、为什么代码要这样写」。

---

## 1. 目录与文件职责

| 文件 | 职责 | 改动注意 |
|---|---|---|
| `index.html` | 入口页面。全部 JS 用 `<script src>` 手动加载，顺序很重要（先基础再视图）。末尾 `?v=N` 防缓存，每次发布需自增 | 新增脚本必须按 state → storage → schedule → router → views → app 的顺序加 |
| `css/style.css` | **唯一的样式文件**。没有拆分、没有预处理器。所有 class 名全局有效，新增 class 前先 grep 确认不重名 | 1000+ 行，新增样式放到对应模块的末尾区块，和已有样式保持一致的命名风格 |
| `js/state.js` | 全局最小工具：`App.state.setRole / getRole`、`setToast`、`escapeHtml`、`getMediaType`、`openMediaViewer / closeMediaViewer`。无业务逻辑 | 新增全局工具优先放这里，跨 view 复用的都放这 |
| `js/storage.js` | **唯一数据层**。三张表 plans / checkins / comments 的全部读写 + 数据迁移。所有视图读/写都必须走它的导出函数，**禁止任何 view 直接 `localStorage.setItem`** | 加字段/改表结构必须加迁移函数（见 §5），不能直接改老字段名 |
| `js/schedule.js` | 频率计算：`ymd` 日期格式化、`isActionDue` 判断动作某日是否应练 | 经过大量场景验证，逻辑不要动。如果改规则必须走产品需求确认 |
| `js/router.js` | 极简路由：`App.router.go(view, params)`、`getCurrent()`、`getParams()`。hash 路由 | 新增视图必须在 `js/app.js` 的 `if/else` 分支里注册，否则 404 回主页 |
| `js/app.js` | 入口渲染：决定「当前角色 × 路由」→ 调哪个 view 函数。绑定隐藏切换角色入口到所有标题 | view 注册在这里，新增一个 view 就要在 if/else 里加一个分支 |
| `js/views/studentHome.js` | 学员主页：计划卡片列表 + 修改/删除按钮 + 新点评横幅 + 老师点评独立入口 | 计划卡片右上角的修改/删除是绝对定位（`position: relative` 放卡片上），改结构注意定位父元素 |
| `js/views/teacherHome.js` | 老师主页 3 tab（今日打卡/全部打卡/我的评论）+ 筛选栏 + 新打卡横幅 + 评论区气泡 + 点赞按钮 + 写点评按钮 + 删除评论 | 结构较复杂（多层嵌套循环），改之前先画层级：日期→学员→系列→动作 |
| `js/views/createPlan.js` | 创建/修改计划。`planId` 存在则进入编辑模式（预填原数据，保留 action id） | 修改模式下**不能给动作重新分配 id**，否则已打卡记录关联丢失，见 §4 |
| `js/views/todayCheckin.js` | 学员今日打卡。按计划分组；每个计划块下内联显示老师点评气泡；支持跳转计划块高亮 | 每个计划块的 id=`s-plan-{planId}`，学员端横幅跳转的滚动锚点 |
| `js/views/actionCheckin.js` | 学员单动作打卡。含 skip 分支（今日无需打卡 → 仍要打卡 → 正常表单） | **所有函数必须定义在任何 `return` 之前**（踩过坑：在 skip 分支 return 后定义的函数无法被调用） |
| `js/views/studentComments.js` | 学员端老师点评列表（独立页）。按日期倒序、计划系列分组展示 | 独立入口在学员主页底部「💬 老师点评」按钮 |
| `js/views/teacherReview.js` | 老师写/修改点评。`fromTab` 参数控制提交后回哪个 tab（today/all） | 提交时会匹配「同日期同学员同 planId 的文字点评记录」替换，不是新增 |

---

## 2. 命名规范

### 2.1 ID 生成
统一用 `storage.js` 的 `_uid(prefix)`，不要在视图里手写时间戳拼接：

| 类型 | 前缀 | 例 |
|---|---|---|
| 计划 plan.id | `p_` | `p_1722750000000_123` |
| 动作 action.id | `a_` | `a_1722750000000_456` |
| 打卡 checkin.id | `c_` | `c_1722750000000_789` |
| 文字评论 comment.id | `cm_` | `cm_1722750000000_101` |
| 点赞 comment.id | `cm_like_` | `cm_like_1722750000000_202` |

### 2.2 日期/时间
- 业务日期统一 **YYYY-MM-DD** 字符串（用 `App.schedule.ymd(dateObj)` 格式，不要自己拼）
- 时间戳统一 **毫秒级整数**（`Date.now()`），不要存秒级
- 周期/频率判断只看业务日期，不看时间戳的具体时分秒

### 2.3 角色
- 存储值：`'student'` / `'teacher'`，**不要存中文**
- UI 显示：`'学员'` / `'老师'`（中文只在展示层出现）
- 切换用隐藏入口：1.5 秒内连续点击页面标题 5 次

---

## 3. UI 规范（代码里的 class 命名）

> 产品层面的层级规范见 PRD §4，这里只写代码对应。

| 层级 | 代码 class | 颜色 |
|---|---|---|
| 一级块容器（目标/日期/学员） | `.level1-block` | 浅灰底 #fafafa，圆角 10px |
| 一级标题 | `.level1-title` | 左边粗蓝竖条 `#4a90d9`（3px），加粗 16px |
| 二级块容器（计划/学员） | `.level2-block` | 浅灰底 #fafafa，圆角 10px，padding 12px |
| 二级标题 | `.level2-title` | 左边浅蓝竖条 `#90c3ff`（3px），14px |
| 动作卡片 | `.checkin-item` 或 `.action-item` | 白底，圆角 8px，有边框 |
| 动作编号标签 | `.action-no` | `#4a90d9` 色底白字，圆角 4px |
| 评论区 | `.comment-area` + `.comment-row` + `.comment-avatar` + `.comment-bubble` | 气泡 `#f0f7ff`，头像圆形 `#4a90d9` + 字"师" |
| 横幅 | `.banner` + `.banner-title` + `.banner-list` + `.banner-item` | 橙色渐变背景 + 呼吸动画 |
| 筛选栏 | `.filter-bar` + `.filter-item` + `.filter-select-label` + `.filter-select` | 居中对齐 |
| 闪烁高亮 | `.highlight-flash` | 橙色边框闪烁 1.5s |

**新增视觉元素时，优先套用以上 class 而不是重写一套**，保证一致性。

---

## 4. 关键历史 Bug（写代码前必须读）

这些 bug 在第一版里踩过并花了较长时间排查，写类似代码时**主动避开**，不要重蹈覆辙。

### Bug #1：点评在 AA/BB 两个系列串扰（★★★ 最严重）

**现象**：给学员的 AA 系列写点评，BB 系列下也显示同一条。

**根因**：早期 `comments` 表只按 `date + user` 匹配，没按 `planId` 隔离；"同日期同学员的所有系列共用一条点评"。

**修复**：`comments` 表增加 `planId` 字段，**所有读写匹配必须带 planId**（见 `storage.js:commentMatchesPlan` 工具函数）。点赞、文字点评、我的评论列表、横幅通知、删除评论——全部走 `(date, planId, studentUserId)` 三维匹配。

**第二版红线**：数据库 `comments` 表的 `planId` 必填 + 加联合索引。建表时缺这一条就是埋雷。

---

### Bug #2：点赞被写点评覆盖

**现象**：先点 👍，再进写点评页提交文字，点赞消失。

**根因**：早期「点赞」和「文字点评」存同一条记录，写点评逻辑会"替换同日同学员的点评"，连带把点赞内容替换掉了。

**修复**：点赞和文字点评作为**两条独立记录**存 `comments` 表：
- 点赞：`content='👍'`，id 前缀 `cm_like_`
- 文字点评：`content='评语文字'`，id 前缀 `cm_`
- 替换/删除时各自匹配各自的内容特征（写点评只替换 `content!=='👍'` 的记录，点赞只判断 `content==='👍'` 的存在性）

---

### Bug #3：今日无需打卡点「仍要打卡」后提交没反应

**现象**：skip 状态动作 → 仍要打卡 → 填时长 → 点击提交打卡按钮无任何反应（连 console 报错都没有）。

**根因**：`actionCheckin.js` 里把 `App.views._submitCheckin = function() {...}` 写在 skip 分支的 `return` 之后。当首次进入页面走 skip 分支 `return` 时，函数赋值语句从未执行，`_submitCheckin` 是 undefined。点击按钮调用 undefined 静默失败。

**修复**：在 `actionCheckin.js` 最开始声明所有变量、挂载所有 `App.views._xxx` 函数，**任何分支条件渲染都放在之后**。其他 view 也按这个顺序写。

---

### Bug #4：修改计划后已打卡记录关联丢失

**现象**：给某个进行中的计划新增一个动作后，之前打的卡全乱了 / 显示不到位。

**根因**：早期编辑模式把 actions 数组里的每个动作都重新生成新 id，老的 checkin.actionId 指向不存在的动作。

**修复**：编辑模式下只给**新增**的动作分配新 id；原有的动作保留原 id。在 `createPlan.js` 里读旧 plan 时把 actions 整个数组拷过来，加新动作时只对新元素 `_uid('a')`。**不要 `actions.map(() => ...id: _uid('a'))` 重写全部。**

---

### Bug #5：删除计划不清理打卡记录

**现象**：删除一个计划后，老师端"全部打卡"还能看到该计划下的打卡记录，点详情报错 planId 不存在。

**根因**：早期 `deletePlan` 只删 plans 表，没级联删 checkins 和 comments。

**修复**：`storage.js:deletePlan` 要原子清理三张表：`plans` 中 id 匹配的一条 + `checkins` 中 planId 匹配的所有条 + `comments` 中 planId 匹配的所有条。第二版后端同样需要级联或外键约束。

---

### Bug #6：媒体查看器在图片查看器的触摸操作和浏览器默认手势冲突

**现象**：移动端尝试捏合缩放时整页被放大（因为没禁 viewport 缩放）。

**修复**：`index.html` 的 meta viewport 加 `maximum-scale=1.0, user-scalable=no`；同时 `.media-viewer img` 加 `touch-action: none` 阻止浏览器的默认滑动缩放。

---

## 5. 数据迁移机制（改表结构必看）

storage.js 末尾有一个 **立即执行的迁移函数区**：`_migrateUserField()`，每次页面加载时判断一个 `localStorage` 标记位（本例是 `user_migrated_v1`），没迁移就跑一次再写标记。

**第二版新增字段按同样模式扩展**：

```javascript
function _migrate_v2_planId() {
  if (localStorage.getItem('cm_planid_migrated')) return;
  var cms = _load(COMMENTS_KEY);
  // 给 comments 补 planId，具体逻辑按需要写
  changed && _save(COMMENTS_KEY, cms);
  localStorage.setItem('cm_planid_migrated', '1');
}
_migrate_v2_planId();
```

**绝对不要直接改老字段名**，因为用户本地 localStorage 里的老数据不会跟着改，刷新后直接报 null 错误。

---

## 6. 测试时的常用操作

| 操作 | 方法 |
|---|---|
| 清全部数据重来 | 浏览器 DevTools → Application → Local Storage → 右键 Clear；刷新页面重走角色选择 |
| 切角色不用清数据 | 任一页面标题 1.5 秒内点击 5 次 |
| 快速造老师端数据 | 学员角色打 3-5 个卡 → 切老师 → 今日打卡/全部打卡里测试筛选、点赞、点评、横幅 |
| 快速造学员通知 | 老师角色点写点评、点赞 → 切学员 → 主页出横幅 |
| 跨设备模拟（第一版做不到，仅用于理解限制） | 用两台电脑各自浏览器打开，各自独立 localStorage，看不到对方的操作 → 验证"必须接后端才互通" |

---

## 7. 移动端适配踩过的点

- `position: sticky` 的 header 要加 `z-index: 10`，否则横幅、tab-bar 会滚到标题上
- iPhone X+ 的刘海屏/底部条用 `env(safe-area-inset-top)` 和 `env(safe-area-inset-bottom)` 加额外 padding
- `<input type="file" capture="environment">` 调手机后置摄像头；没写 capture 会让用户选"拍照/相册"，不是我们要的
- iOS Safari 视频默认全屏，加 `playsinline` 属性才会内联播放
- 手机端点击有 300ms 延迟 + 高亮灰框：meta 里 `user-scalable=no` + 全局 `-webkit-tap-highlight-color: transparent` 解决
- 长按弹出系统菜单（保存图片、复制）：关键元素加 `-webkit-touch-callout: none`

---

## 8. 维护原则

1. **storage.js 是数据唯一入口**。任何 view 里写了 `localStorage.setItem / getItem` 都是违规，必须封到 storage.js 的函数里。
2. **第一版没拆组件的原因**：无构建工具 + 原生 JS + 需要你能直接打开不编译。第二版迁 Vite+Vue/React 后，按 §1 的文件职责拆组件（计划卡片一个组件、评论区一个组件、横幅一个组件、筛选栏一个组件）。
3. **改频率/周期逻辑前先确认需求**：schedule.js 看起来很绕，但每个条件分支背后都有一个用户亲口说过的规则。改之前翻 PRD §3.3，不要凭直觉。
4. **toast / 横幅 / confirm**：通知一律用这三种，不要在页面里内联堆 div。

---

## 9. 后续备选（TODO Backlog）

> 这些功能不是上线阻塞项，**先记着**，后期看需要再加。优先级不分先后。

| # | 功能 | 备注 |
|---|---|---|
| 1 | **Admin 首页统计卡片** | 显示"注册学员 X 人 / 老师 X 人 / 今日打卡 X 条"。后端加一个 `GET /api/admin/stats` 聚合接口，前端 adminPanel 顶部加 3 张小卡片 |
| 2 | Token 持久化 | 现在 token 存在内存 Map，服务器一重启所有人掉线。方案 A：SQLite 存 token 表；方案 B：JWT（无状态，多进程部署友好） |
| 3 | Token 有效期 | 永不过期（除非重启）→ 加 TTL（比如 7 天）并实现 refresh 机制 |
| 4 | 登录防暴力破解 | 同 IP + 同用户名连续输错 5 次 → 锁定 5 分钟 |
| 5 | CORS 收紧 | 现在 `cors()` 全开，部署时指定具体域名白名单 |
| 6 | 媒体文件迁移 | 现在 DataURL base64 存 SQLite，量大了改存对象存储（腾讯云 COS / 阿里云 OSS），checkins 表的 `media_url` 列继续用，只是内容换成 URL |
| 7 | Toast 组件统一化 | `App.state.setToast` 已写但 views 没统一渲染，可以做个全局 toast 组件挂 body |
| 8 | 数据备份导出 | admin 加一个"导出备份"按钮，直接下载当前 `yoga.db` 文件作为备份 |
