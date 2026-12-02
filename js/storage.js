// 数据存储（第一版用 localStorage）
App.storage = (function () {
  var PLANS_KEY = 'plans';
  var CHECKINS_KEY = 'checkins';
  var COMMENTS_KEY = 'comments';

  // 第一版默认用户名（后期替换为登录用户名）
  var DEFAULT_USER = '学员';

  function getCurrentUser() {
    return localStorage.getItem('username') || DEFAULT_USER;
  }

  function _load(key) {
    var raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  }

  function _save(key, list) {
    localStorage.setItem(key, JSON.stringify(list));
  }

  function _uid(prefix) {
    return prefix + '_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  }

  // --------- 计划 ---------
  function getAllPlans() {
    return _load(PLANS_KEY);
  }

  function saveAllPlans(list) {
    _save(PLANS_KEY, list);
  }

  function addPlan(plan) {
    var list = getAllPlans();
    plan.id = _uid('p');
    plan.status = 'not_started'; // not_started | active | done
    plan.createdAt = Date.now();
    plan.user = getCurrentUser();
    // 给每个动作加 id
    if (plan.actions) {
      for (var i = 0; i < plan.actions.length; i++) {
        plan.actions[i].id = _uid('a');
      }
    }
    list.push(plan);
    saveAllPlans(list);
    return plan;
  }

  function getPlanById(id) {
    var list = getAllPlans();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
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

  function updatePlan(id, updater) {
    var list = getAllPlans();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        updater(list[i]);
        break;
      }
    }
    saveAllPlans(list);
  }

  // 删除计划（同时清理相关打卡和点评）
  function deletePlan(id) {
    var plans = getAllPlans().filter(function (p) { return p.id !== id; });
    saveAllPlans(plans);
    var cks = getAllCheckins().filter(function (c) { return c.planId !== id; });
    saveAllCheckins(cks);
    var cms = getAllComments().filter(function (c) { return c.planId !== id; });
    _save(COMMENTS_KEY, cms);
  }

  // --------- 打卡记录 ---------
  // checkin = {id, planId, planName, actionId, actionDesc, durationMinutes, mediaDataUrl, date(YYYY-MM-DD), createdAt}
  function getAllCheckins() {
    return _load(CHECKINS_KEY);
  }

  function saveAllCheckins(list) {
    _save(CHECKINS_KEY, list);
  }

  function addCheckin(checkin) {
    var list = getAllCheckins();
    checkin.id = _uid('c');
    checkin.createdAt = Date.now();
    checkin.user = getCurrentUser();
    list.push(checkin);
    saveAllCheckins(list);
    return checkin;
  }

  // 某动作在某天是否已打卡（按用户）
  function isActionCheckedToday(planId, actionId, dateStr, user) {
    var list = getAllCheckins();
    if (!user) user = getCurrentUser();
    for (var i = 0; i < list.length; i++) {
      if (list[i].planId === planId && list[i].actionId === actionId && list[i].date === dateStr && list[i].user === user) {
        return true;
      }
    }
    return false;
  }

  // 获取某天某学员的全部打卡记录（不传 user 则返回所有用户的）
  function getCheckinsByDate(dateStr, user) {
    var all = getAllCheckins();
    var out = [];
    for (var i = 0; i < all.length; i++) {
      if (all[i].date !== dateStr) continue;
      if (user && all[i].user !== user) continue;
      out.push(all[i]);
    }
    return out;
  }

  // 获取全部打卡记录（按日期倒序）
  function getAllCheckinsSorted() {
    var all = getAllCheckins();
    all.sort(function (a, b) { return b.createdAt - a.createdAt; });
    return all;
  }

  // --------- 老师点评 ---------
  // comment = {id, date(YYYY-MM-DD), planName, content, createdAt}
  function getAllComments() {
    return _load(COMMENTS_KEY);
  }

  function addComment(comment) {
    var list = getAllComments();
    comment.id = _uid('cm');
    comment.createdAt = Date.now();
    if (!comment.user) comment.user = getCurrentUser();
    list.push(comment);
    _save(COMMENTS_KEY, list);
    return comment;
  }

  // 某天某学员是否已点评
  function isDateCommented(dateStr, user) {
    var list = getAllComments();
    for (var i = 0; i < list.length; i++) {
      if (list[i].date === dateStr && list[i].user === user) return true;
    }
    return false;
  }

  // 获取某天某学员的点评
  function getCommentByDate(dateStr, user) {
    var list = getAllComments();
    for (var i = 0; i < list.length; i++) {
      if (list[i].date === dateStr && list[i].user === user) return list[i];
    }
    return null;
  }

  // 全部点评（按时间倒序）
  function getAllCommentsSorted() {
    var all = getAllComments();
    all.sort(function (a, b) { return b.createdAt - a.createdAt; });
    return all;
  }

  // 按 id 删除点评
  function deleteCommentById(id) {
    var list = getAllComments();
    var filtered = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id !== id) filtered.push(list[i]);
    }
    _save(COMMENTS_KEY, filtered);
  }

  // 判断某条点评是否属于某计划（新数据用 planId，旧数据兜底用 planName）
  function commentMatchesPlan(comment, planId, planNameEnc) {
    if (comment.planId) return comment.planId === planId;
    return comment.planName === planNameEnc;
  }

  // 获取某学员的全部点评（按时间倒序）
  function getCommentsByUser(user) {
    var all = getAllComments();
    var out = [];
    for (var i = 0; i < all.length; i++) {
      if ((all[i].user || '我') === user) out.push(all[i]);
    }
    out.sort(function (a, b) { return b.createdAt - a.createdAt; });
    return out;
  }

  // 获取某学员某日某计划的点评（按时间正序）
  function getCommentsByUserPlan(dateStr, user, planId, planNameEnc) {
    var all = getAllComments();
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c.date !== dateStr) continue;
      if ((c.user || '我') !== user) continue;
      if (!commentMatchesPlan(c, planId, planNameEnc)) continue;
      out.push(c);
    }
    out.sort(function (a, b) { return a.createdAt - b.createdAt; });
    return out;
  }

  // 一次性数据迁移：user="我" → user="学员"
  function _migrateUserField() {
    if (localStorage.getItem('user_migrated_v1')) return;
    var changed = false;
    var plans = _load(PLANS_KEY);
    for (var i = 0; i < plans.length; i++) {
      if (plans[i].user === '我') { plans[i].user = '学员'; changed = true; }
    }
    if (changed) _save(PLANS_KEY, plans);

    var cks = _load(CHECKINS_KEY);
    changed = false;
    for (var j = 0; j < cks.length; j++) {
      if (cks[j].user === '我') { cks[j].user = '学员'; changed = true; }
      if (!cks[j].user) { cks[j].user = '学员'; changed = true; }
    }
    if (changed) _save(CHECKINS_KEY, cks);

    var cms = _load(COMMENTS_KEY);
    changed = false;
    for (var k = 0; k < cms.length; k++) {
      if (cms[k].user === '我') { cms[k].user = '学员'; changed = true; }
      if (!cms[k].user) { cms[k].user = '学员'; changed = true; }
    }
    if (changed) _save(COMMENTS_KEY, cms);

    localStorage.setItem('user_migrated_v1', '1');
  }
  _migrateUserField();

  return {
    getCurrentUser: getCurrentUser,
    // 兼容老接口名
    getAll: getAllPlans,
    addPlan: addPlan,
    getById: getPlanById,
    update: updatePlan,
    // 计划
    getAllPlans: getAllPlans,
    getPlanById: getPlanById,
    getActionById: getActionById,
    updatePlan: updatePlan,
    deletePlan: deletePlan,
    // 打卡
    getAllCheckins: getAllCheckins,
    addCheckin: addCheckin,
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
    commentMatchesPlan: commentMatchesPlan,
    getCommentsByUser: getCommentsByUser,
    getCommentsByUserPlan: getCommentsByUserPlan
  };
})();
