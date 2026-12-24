// 数据存储层 V2 — 后端 fetch + 内存缓存
// 读操作：同步返回缓存数据（views 层不用改）
// 写操作：返回 Promise（views 层调用处加 await）
App.storage = (function () {
  var TOKEN_KEY = 'auth_token';
  var USER_KEY = 'auth_user';

  // 内存缓存（登录后由 initCache 填充）
  var cache = {
    plans: [],
    checkins: [],
    comments: []
  };

  function _token() { return localStorage.getItem(TOKEN_KEY); }
  function _setToken(t) { localStorage.setItem(TOKEN_KEY, t); }
  function _clearToken() { localStorage.removeItem(TOKEN_KEY); }

  function _setUser(u) { localStorage.setItem(USER_KEY, JSON.stringify(u)); }
  function _getUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch (e) { return null; }
  }
  function _clearUser() { localStorage.removeItem(USER_KEY); }

  function _authHeaders(contentType) {
    var h = {};
    if (contentType) h['Content-Type'] = contentType;
    var t = _token();
    if (t) h['Authorization'] = 'Bearer ' + t;
    return h;
  }

  async function _fetchJSON(url, opts) {
    opts = opts || {};
    opts.headers = Object.assign(_authHeaders(opts.body ? 'application/json' : null), opts.headers || {});
    var res = await fetch(url, opts);
    var data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      // 登录接口的 401 = 用户名或密码错误，不清缓存不跳页
      if (res.status === 401 && url.includes('/api/auth/login')) {
        var loginErr = new Error('用户名或密码错误');
        loginErr.status = 401;
        throw loginErr;
      }
      // 其他接口的 401 = token 失效 → 清本地登录态并跳回登录页
      if (res.status === 401) {
        _clearToken();
        _clearUser();
        cache.plans = [];
        cache.checkins = [];
        cache.comments = [];
        if (typeof App !== 'undefined' && App.app && typeof App.app._forceLogin === 'function') {
          App.app._forceLogin();
        } else {
          App.router.current = null;
          location.reload();
        }
        var authErr = new Error('登录已过期，请重新登录');
        authErr.status = 401;
        throw authErr;
      }
      var msg = (data && data.error) || ('HTTP ' + res.status);
      var err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // ---------- 认证 ----------
  async function login(username, password) {
    var data = await _fetchJSON('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: username, password: password })
    });
    _setToken(data.token);
    _setUser(data.user);
    await initCache();
    return data.user;
  }

  async function register(username, password, nickname, role) {
    var data = await _fetchJSON('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username: username, password: password, nickname: nickname, role: role })
    });
    _setToken(data.token);
    _setUser(data.user);
    await initCache();
    return data.user;
  }

  async function logout() {
    try { await _fetchJSON('/api/auth/logout', { method: 'POST' }); } catch (e) {}
    _clearToken();
    _clearUser();
    cache.plans = [];
    cache.checkins = [];
    cache.comments = [];
  }

  async function changePassword(oldPwd, newPwd) {
    return _fetchJSON('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ oldPassword: oldPwd, newPassword: newPwd })
    });
  }

  async function updateCurrentUserNickname(nickname) {
    var res = await _fetchJSON('/api/auth/nickname', {
      method: 'PUT',
      body: JSON.stringify({ nickname: nickname })
    });
    // 同步更新本地缓存的 user（这样页面刷新前 getCurrentUserInfo() 就能读到新昵称）
    var u = _getUser();
    if (u) { u.nickname = nickname; _setUser(u); }
    return res;
  }

  function getCurrentUser() {
    var u = _getUser();
    if (!u) return '未登录';
    // 返回 nickname（优先），无 nickname 则 username
    return u.nickname || u.username;
  }

  function getCurrentUserInfo() { return _getUser(); }
  function isLoggedIn() { return !!_token() && !!_getUser(); }

  // ---------- V1 兼容映射 ----------
  // 把后端返回的 V2 字段，附加 V1 旧字段别名，让 views 层读操作基本不用改
  function _compatPlan(p) {
    if (!p) return p;
    p.period = { num: p.periodCount || 1, unit: p.periodUnit || 'week' };
    return p;
  }
  function _compatCheckin(c) {
    if (!c) return c;
    c.mediaDataUrl = c.mediaUrl;     // V1 字段名
    c.user = c.userName;              // V1 字段名（学员名字符串）
    return c;
  }
  function _compatComment(c) {
    if (!c) return c;
    c.user = c.studentName;           // V1 字段名（学员名）
    return c;
  }

  // ---------- 缓存初始化 ----------
  async function initCache() {
    if (!_token()) return;
    try {
      var results = await Promise.all([
        _fetchJSON('/api/plans'),
        _fetchJSON('/api/checkins/all-sorted'),
        _fetchJSON('/api/comments/mine').catch(function() {
          return _fetchJSON('/api/comments/all-sorted');
        })
      ]);
      cache.plans = (results[0] || []).map(_compatPlan);
      cache.checkins = (results[1] || []).map(_compatCheckin);
      cache.comments = (results[2] || []).map(_compatComment);
      cache.checkins.sort(function(a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return a.createdAt - b.createdAt;
      });
    } catch (e) {
      console.error('[storage] initCache failed:', e.message);
    }
  }

  // ---------- 计划 ----------
  function getAllPlans() { return cache.plans.slice(); }
  function getAll() { return getAllPlans(); } // 兼容旧接口

  function getPlanById(id) {
    for (var i = 0; i < cache.plans.length; i++) {
      if (cache.plans[i].id === id) return cache.plans[i];
    }
    return null;
  }

  function getActionById(planId, actionId) {
    var plan = getPlanById(planId);
    if (!plan || !plan.actions) return null;
    for (var i = 0; i < plan.actions.length; i++) {
      if (plan.actions[i].id === actionId) return plan.actions[i];
    }
    return null;
  }

  // 给 actions 数组里没有 id 的补生成 V1 格式的 id
  function _ensureActionIds(actions) {
    if (!Array.isArray(actions)) return actions;
    for (var i = 0; i < actions.length; i++) {
      if (!actions[i].id) {
        actions[i].id = 'a_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
      }
    }
    return actions;
  }

  async function addPlan(plan) {
    var actions = _ensureActionIds(plan.actions || []);
    var data = await _fetchJSON('/api/plans', {
      method: 'POST',
      body: JSON.stringify({
        name: plan.name,
        actions: actions,
        periodCount: plan.periodCount || (plan.period && plan.period.num) || 1,
        periodUnit: plan.periodUnit || (plan.period && plan.period.unit) || 'week',
        recreatedFrom: plan.recreatedFrom || null
      })
    });
    data = _compatPlan(data);
    cache.plans.unshift(data);
    return data;
  }

  // V1 的 updatePlan(planId, updaterFn) 签名：updaterFn(planObj) 直接修改对象
  // V2 改成：fetch 后端 PATCH，然后更新缓存
  async function updatePlan(id, updaterOrPatch) {
    var plan = getPlanById(id);
    if (!plan) throw new Error('计划不存在');

    var patch;
    if (typeof updaterOrPatch === 'function') {
      // V1 风格：updater(plan) 修改对象
      var copy = JSON.parse(JSON.stringify(plan));
      updaterOrPatch(copy);
      // 计算差异
      patch = {};
      ['name', 'actions', 'periodCount', 'periodUnit', 'status', 'startedAt'].forEach(function(k) {
        if (JSON.stringify(copy[k]) !== JSON.stringify(plan[k])) patch[k] = copy[k];
      });
    } else {
      patch = updaterOrPatch || {};
    }

    if (Object.keys(patch).length === 0) return plan;

    // 如果 patch 里有 actions，确保每个都有 id
    if (patch.actions) patch.actions = _ensureActionIds(patch.actions);

    var data = await _fetchJSON('/api/plans/' + id, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
    data = _compatPlan(data);
    for (var i = 0; i < cache.plans.length; i++) {
      if (cache.plans[i].id === id) { cache.plans[i] = data; break; }
    }
    return data;
  }

  async function deletePlan(id) {
    await _fetchJSON('/api/plans/' + id, { method: 'DELETE' });
    cache.plans = cache.plans.filter(function(p) { return p.id !== id; });
    cache.checkins = cache.checkins.filter(function(c) { return c.planId !== id; });
    cache.comments = cache.comments.filter(function(c) { return c.planId !== id; });
  }

  // ---------- 打卡记录 ----------
  function getAllCheckins() { return cache.checkins.slice(); }

  async function addCheckin(checkin) {
    var data = await _fetchJSON('/api/checkins', {
      method: 'POST',
      body: JSON.stringify({
        planId: checkin.planId,
        planName: checkin.planName,
        actionId: checkin.actionId,
        actionDesc: checkin.actionDesc,
        durationMinutes: checkin.durationMinutes,
        mediaUrl: checkin.mediaDataUrl || checkin.mediaUrl,
        date: checkin.date
      })
    });
    data = _compatCheckin(data);
    cache.checkins.unshift(data);
    return data;
  }

  async function updateCheckin(id, patch) {
    var body = {};
    if (patch.durationMinutes !== undefined) body.durationMinutes = patch.durationMinutes;
    if (patch.mediaUrl !== undefined) body.mediaUrl = patch.mediaUrl;
    var data = await _fetchJSON('/api/checkins/' + id, {
      method: 'PUT',
      body: JSON.stringify(body)
    });
    data = _compatCheckin(data);
    // 更新缓存
    for (var i = 0; i < cache.checkins.length; i++) {
      if (cache.checkins[i].id === id) {
        cache.checkins[i] = data;
        break;
      }
    }
    return data;
  }

  async function deleteCheckin(id) {
    await _fetchJSON('/api/checkins/' + id, { method: 'DELETE' });
    cache.checkins = cache.checkins.filter(function(c) { return c.id !== id; });
    return { ok: true };
  }

  function isActionCheckedToday(planId, actionId, dateStr, user) {
    // V1 签名里 user 参数在 V2 后端无用（后端按 token 过滤），保留兼容
    for (var i = 0; i < cache.checkins.length; i++) {
      var c = cache.checkins[i];
      if (c.planId === planId && c.actionId === actionId && c.date === dateStr) {
        return true;
      }
    }
    return false;
  }

  function getCheckinsByDate(dateStr, user) {
    var out = [];
    for (var i = 0; i < cache.checkins.length; i++) {
      if (cache.checkins[i].date !== dateStr) continue;
      // V2 不再按 user 字符串过滤（已在后端按 token 过滤）
      out.push(cache.checkins[i]);
    }
    return out;
  }

  function getAllCheckinsSorted() {
    var all = cache.checkins.slice();
    all.sort(function(a, b) { return b.createdAt - a.createdAt; });
    return all;
  }

  // ---------- 老师点评 ----------
  function getAllComments() { return cache.comments.slice(); }

  async function addComment(comment) {
    // 反查 studentUserId：V1 views 只传 userName 字符串，需要从缓存里找 userId
    var studentUserId = comment.studentUserId || comment.studentId;
    if (!studentUserId && comment.userName) {
      for (var ci = 0; ci < cache.checkins.length; ci++) {
        if (cache.checkins[ci].userName === comment.userName) {
          studentUserId = cache.checkins[ci].userId;
          break;
        }
      }
    }
    if (!studentUserId && comment.user) {
      // 兼容传 user 字符串（V1 字段）
      for (var ci2 = 0; ci2 < cache.checkins.length; ci2++) {
        if (cache.checkins[ci2].userName === comment.user || cache.checkins[ci2].user === comment.user) {
          studentUserId = cache.checkins[ci2].userId;
          break;
        }
      }
    }
    if (!studentUserId) {
      throw new Error('找不到学员 userId，请确认该学员有打卡记录');
    }

    var data = await _fetchJSON('/api/comments', {
      method: 'POST',
      body: JSON.stringify({
        date: comment.date,
        planId: comment.planId,
        planName: comment.planName,
        studentUserId: studentUserId,
        content: comment.content
      })
    });
    data = _compatComment(data);
    cache.comments.push(data);
    return data;
  }

  function isDateCommented(dateStr, user) {
    // V2 里用 planId 匹配（更精确），保留旧接口兼容
    var seen = {};
    for (var i = 0; i < cache.comments.length; i++) {
      if (cache.comments[i].date === dateStr) seen[cache.comments[i].planId] = true;
    }
    return seen;
  }

  function getCommentByDate(dateStr, user) {
    // 返回该日期第一条点评（V1 语义，V2 实际可能多条）
    for (var i = 0; i < cache.comments.length; i++) {
      if (cache.comments[i].date === dateStr) return cache.comments[i];
    }
    return null;
  }

  function getAllCommentsSorted() {
    var all = cache.comments.slice();
    all.sort(function(a, b) { return b.createdAt - a.createdAt; });
    return all;
  }

  async function deleteCommentById(id) {
    await _fetchJSON('/api/comments/' + id, { method: 'DELETE' });
    cache.comments = cache.comments.filter(function(c) { return c.id !== id; });
  }

  async function _patchComment(id, content) {
    var data = await _fetchJSON('/api/comments/' + id, {
      method: 'PATCH',
      body: JSON.stringify({ content: content })
    });
    data = _compatComment(data);
    for (var i = 0; i < cache.comments.length; i++) {
      if (cache.comments[i].id === id) { cache.comments[i] = data; break; }
    }
    return data;
  }

  // V1: commentMatchesPlan(comment, planId, planNameEnc)
  // V2: comment 对象有 planId，直接匹配
  function commentMatchesPlan(comment, planId, planNameEnc) {
    if (!comment) return false;
    if (comment.planId) return comment.planId === planId;
    // 兜底：用 planName（URL 解码后比较）
    var name = planNameEnc ? decodeURIComponent(planNameEnc) : null;
    if (name && comment.planName) return comment.planName === name;
    return false;
  }

  function getCommentsByUser(user) {
    // V2: user 参数（nickname 字符串）已不精确，改为从缓存取全部
    var all = cache.comments.slice();
    all.sort(function(a, b) { return b.createdAt - a.createdAt; });
    return all;
  }

  function getCommentsByUserPlan(dateStr, user, planId, planNameEnc) {
    var out = [];
    for (var i = 0; i < cache.comments.length; i++) {
      var c = cache.comments[i];
      if (c.date !== dateStr) continue;
      if (!commentMatchesPlan(c, planId, planNameEnc)) continue;
      out.push(c);
    }
    out.sort(function(a, b) { return a.createdAt - b.createdAt; });
    return out;
  }

  // ---------- 管理员操作 ----------
  async function adminListUsers() {
    return _fetchJSON('/api/admin/users');
  }

  async function adminResetPassword(userId) {
    return _fetchJSON('/api/admin/users/' + userId + '/reset-password', { method: 'POST' });
  }

  async function adminToggleDisable(userId) {
    return _fetchJSON('/api/admin/users/' + userId + '/toggle-disable', { method: 'POST' });
  }

  async function adminDeleteUser(userId) {
    return _fetchJSON('/api/admin/users/' + userId, { method: 'DELETE' });
  }

  return {
    // 认证
    login: login,
    register: register,
    logout: logout,
    changePassword: changePassword,
    updateCurrentUserNickname: updateCurrentUserNickname,
    getCurrentUser: getCurrentUser,
    getCurrentUserInfo: getCurrentUserInfo,
    isLoggedIn: isLoggedIn,
    // 缓存
    initCache: initCache,
    // 兼容老接口名
    getAll: getAll,
    getById: getPlanById,
    update: updatePlan,
    // 计划
    getAllPlans: getAllPlans,
    getPlanById: getPlanById,
    getActionById: getActionById,
    addPlan: addPlan,
    updatePlan: updatePlan,
    deletePlan: deletePlan,
    // 打卡
    getAllCheckins: getAllCheckins,
    addCheckin: addCheckin,
    updateCheckin: updateCheckin,
    deleteCheckin: deleteCheckin,
    isActionCheckedToday: isActionCheckedToday,
    getCheckinsByDate: getCheckinsByDate,
    getAllCheckinsSorted: getAllCheckinsSorted,
    // 点评
    getAllComments: getAllComments,
    addComment: addComment,
    isDateCommented: isDateCommented,
    getCommentByDate: getCommentByDate,
    getAllCommentsSorted: getAllCommentsSorted,
    deleteCommentById: deleteCommentById,
    _patchComment: _patchComment,
    commentMatchesPlan: commentMatchesPlan,
    getCommentsByUser: getCommentsByUser,
    getCommentsByUserPlan: getCommentsByUserPlan,
    // 管理员
    adminListUsers: adminListUsers,
    adminResetPassword: adminResetPassword,
    adminToggleDisable: adminToggleDisable,
    adminDeleteUser: adminDeleteUser
  };
})();
