// 老师主页：今日打卡 / 全部打卡 / 我的评论
App.views = App.views || {};

// ===== 辅助函数 =====

// 渲染可点击的媒体缩略图（图片直接显示，视频显示首帧 + 播放图标）
function _renderMedia(dataUrl) {
  if (!dataUrl) return '';
  var mtype = getMediaType(dataUrl);
  var inner = '';
  if (mtype === 'video') {
    inner = '<video src="' + dataUrl + '" muted preload="metadata"></video><div class="media-play-icon">▶</div>';
  } else if (mtype === 'image') {
    inner = '<img src="' + dataUrl + '">';
  } else {
    // 未知类型，按图片兜底
    inner = '<img src="' + dataUrl + '">';
  }
  return '<div class="media-thumb-wrap" onclick="App.views._openThumb(this)">' + inner + '</div>';
}

// 点击缩略图打开媒体查看器
App.views._openThumb = function (wrapEl) {
  var vid = wrapEl.querySelector('video');
  var img = wrapEl.querySelector('img');
  if (vid) {
    openMediaViewer(vid.src, 'video');
  } else if (img) {
    openMediaViewer(img.src, 'image');
  }
};

// 获取某学员某日某计划的状态（点赞、点评、评论列表），按 planId 隔离
function _getPlanStatus(dateStr, user, planId, planNameEnc) {
  var all = App.storage.getAllComments();
  var hasLike = false, hasText = false, cms = [];
  for (var i = 0; i < all.length; i++) {
    var c = all[i];
    if (c.date !== dateStr) continue;
    if ((c.user || '我') !== user) continue;
    if (!App.storage.commentMatchesPlan(c, planId, planNameEnc)) continue;
    if (c.content === '👍') hasLike = true;
    else if (c.content && c.content.trim().length > 0) hasText = true;
    cms.push(c);
  }
  cms.sort(function (a, b) { return a.createdAt - b.createdAt; });
  return { hasLike: hasLike, hasText: hasText, cms: cms };
}

// 判断状态是否通过筛选
function _passFilter(status, likeFilter, commentFilter) {
  if (likeFilter === 'liked' && !status.hasLike) return false;
  if (likeFilter === 'unliked' && status.hasLike) return false;
  if (commentFilter === 'commented' && !status.hasText) return false;
  if (commentFilter === 'uncommented' && status.hasText) return false;
  return true;
}

// 读取筛选状态
function _getFilter(tab) {
  var raw = sessionStorage.getItem('teacherFilter');
  var all = raw ? JSON.parse(raw) : {};
  if (!all[tab]) all[tab] = {};
  var defaults = { user: 'all', like: 'all', comment: 'all', date: 'all' };
  for (var k in defaults) {
    if (!all[tab][k]) all[tab][k] = defaults[k];
  }
  return all[tab];
}
function _setFilter(tab, key, val) {
  var raw = sessionStorage.getItem('teacherFilter');
  var all = raw ? JSON.parse(raw) : {};
  if (!all[tab]) all[tab] = {};
  all[tab][key] = val;
  sessionStorage.setItem('teacherFilter', JSON.stringify(all));
}

// 渲染筛选栏
function _renderFilterBar(tab, users, dates) {
  var f = _getFilter(tab);
  var html = '<div class="filter-bar">';
  if (tab === 'all' && dates) {
    html += '<div class="filter-item"><label class="filter-select-label">日期</label>' +
      '<select class="filter-select" onchange="App.views._applyFilter(\'all\',\'date\',this.value)">' +
      '<option value="all"' + (f.date === 'all' ? ' selected' : '') + '>全部</option>';
    for (var d = 0; d < dates.length; d++) {
      html += '<option value="' + dates[d] + '"' + (f.date === dates[d] ? ' selected' : '') + '>' + dates[d] + '</option>';
    }
    html += '</select></div>';
  }
  if (users && users.length > 0) {
    html += '<div class="filter-item"><label class="filter-select-label">学员</label>' +
      '<select class="filter-select" onchange="App.views._applyFilter(\'' + tab + '\',\'user\',this.value)">' +
      '<option value="all"' + (f.user === 'all' ? ' selected' : '') + '>全部</option>';
    for (var u = 0; u < users.length; u++) {
      var uenc = encodeURIComponent(users[u]);
      html += '<option value="' + uenc + '"' + (f.user === uenc ? ' selected' : '') + '>' + users[u] + '</option>';
    }
    html += '</select></div>';
  }
  html += '<div class="filter-item"><label class="filter-select-label">点赞</label>' +
    '<select class="filter-select" onchange="App.views._applyFilter(\'' + tab + '\',\'like\',this.value)">' +
    '<option value="all"' + (f.like === 'all' ? ' selected' : '') + '>全部</option>' +
    '<option value="liked"' + (f.like === 'liked' ? ' selected' : '') + '>已点赞</option>' +
    '<option value="unliked"' + (f.like === 'unliked' ? ' selected' : '') + '>未点赞</option>' +
    '</select></div>';
  html += '<div class="filter-item"><label class="filter-select-label">点评</label>' +
    '<select class="filter-select" onchange="App.views._applyFilter(\'' + tab + '\',\'comment\',this.value)">' +
    '<option value="all"' + (f.comment === 'all' ? ' selected' : '') + '>全部</option>' +
    '<option value="commented"' + (f.comment === 'commented' ? ' selected' : '') + '>已点评</option>' +
    '<option value="uncommented"' + (f.comment === 'uncommented' ? ' selected' : '') + '>未点评</option>' +
    '</select></div>';
  html += '</div>';
  // 一键点赞按钮（仅今日打卡 / 全部打卡 tab 显示）
  if (tab !== 'myComments') {
    var unliked = _countUnliked(tab);
    if (unliked === 0) {
      html += '<button class="quick-like-all-btn done" disabled style="cursor:default">✅ 已全部点赞</button>';
    } else {
      html += '<button class="quick-like-all-btn" onclick="App.views._quickLikeAll(\'' + tab + '\')">👍 一键点赞未点赞项</button>';
    }
  }
  return html;
}

// 统计当前 tab 下未点赞的 (date, user, planId) 组合数
function _countUnliked(tab) {
  var todayStr = App.schedule.ymd(new Date());
  var checks = tab === 'today'
    ? App.storage.getCheckinsByDate(todayStr)
    : App.storage.getAllCheckinsSorted();
  if (!checks || checks.length === 0) return 0;
  var combos = {};
  for (var i = 0; i < checks.length; i++) {
    var c = checks[i];
    var u = c.user || '我';
    var key = (c.date || todayStr) + '|' + u + '|' + c.planId;
    if (!combos[key]) combos[key] = { date: c.date || todayStr, user: u, planId: c.planId, planName: c.planName };
  }
  var cms = App.storage.getAllComments();
  var count = 0;
  for (var k in combos) {
    var combo = combos[k];
    var liked = false;
    for (var ci = 0; ci < cms.length; ci++) {
      var cm = cms[ci];
      if (cm.date !== combo.date) continue;
      if ((cm.user || '我') !== combo.user) continue;
      if (cm.content !== '👍') continue;
      if (!App.storage.commentMatchesPlan(cm, combo.planId, encodeURIComponent(combo.planName))) continue;
      liked = true;
      break;
    }
    if (!liked) count++;
  }
  return count;
}

// 点击打卡块进入详情（子按钮通过 onclick 自带阻断，不再冒泡）
App.views._jumpToDetail = function (dateStr, user, planName, planId, fromTab, e) {
  if (e) e.stopPropagation();
  App.router.go('teacherReview', {
    date: dateStr, user: user, planName: planName, planId: planId, fromTab: fromTab
  });
};

// 渲染单个学员-计划块（带 id 用于滚动定位）
function _renderPlanBlock(dateStr, user, planId, plan, status, fromTab, blockId) {
  var detailJs = 'App.views._jumpToDetail(\'' + dateStr + '\', \'' + encodeURIComponent(user) + '\', \'' + encodeURIComponent(plan.planName) + '\', \'' + planId + '\', \'' + fromTab + '\', event)';
  var html = '<div class="level2-block clickable-block" style="background:#fff;margin-top:8px" id="' + blockId + '" onclick="' + detailJs + '">' +
    '<div class="level2-title">' + plan.planName +
    (status.hasLike ? '<span class="tag tag-like">👍 已点赞</span>' : '') +
    (status.hasText ? '<span class="tag tag-done">已点评</span>' : '') +
    '</div>';
  for (var i = 0; i < plan.items.length; i++) {
    var it = plan.items[i];
    html += '<div class="checkin-item">' +
      '<div class="checkin-check">✓</div>' +
      '<div class="checkin-main">' +
      '<div class="checkin-desc">' + (it.actionDesc || '（无描述）') + '</div>' +
      '<div class="checkin-freq">练习 ' + App.state.formatDuration(it.durationMinutes) + '</div>' +
      _renderMedia(it.mediaDataUrl) +
      '</div></div>';
  }
  // 评论区（阻断冒泡，防止点删除/点评论气泡也跳到详情）
  if (status.cms.length > 0) {
    html += '<div class="comment-area" onclick="event.stopPropagation()">';
    for (var m = 0; m < status.cms.length; m++) {
      var mc = status.cms[m];
      html += '<div class="comment-row">' +
        '<span class="comment-avatar">师</span>' +
        '<div class="comment-bubble">' + (mc.content === '👍' ? '👍' : escapeHtml(mc.content)) + '</div>' +
        '<button class="comment-del-btn" onclick="App.views._deleteComment(\'' + mc.id + '\', \'' + fromTab + '\', event)">🗑</button>' +
        '</div>';
    }
    html += '</div>';
  }
  html += '<div class="btn-group" onclick="event.stopPropagation()">' +
    '<button class="like-btn ' + (status.hasLike ? 'liked' : '') + '" onclick="App.views._teacherQuickLike(\'' + dateStr + '\', \'' + encodeURIComponent(user) + '\', \'' + encodeURIComponent(plan.planName) + '\', \'' + planId + '\', \'' + fromTab + '\', event)">' + (status.hasLike ? '👍 已赞' : '👍 点赞') + '</button>' +
    '<button class="primary-btn" style="flex:1" onclick="App.router.go(\'teacherReview\', {date: \'' + dateStr + '\', user: \'' + encodeURIComponent(user) + '\', planName: \'' + encodeURIComponent(plan.planName) + '\', planId: \'' + planId + '\', fromTab: \'' + fromTab + '\'})">' + (status.hasText ? '修改点评' : '写点评') + '</button>' +
    '</div>';
  html += '</div>';
  return html;
}

// ===== 主函数 =====
App.views.teacherHome = function () {
  var appEl = document.getElementById('app');
  var params = App.router.getParams();
  var tab = params.tab || 'today';
  var todayStr = App.schedule.ymd(new Date());
  var mainHtml = '';
  var allUsers = [];
  var allDates = [];

  // 清除旧轮询
  if (App._teacherPollTimer) { clearInterval(App._teacherPollTimer); App._teacherPollTimer = null; }

  if (tab === 'today') {
    var todayCheckins = App.storage.getCheckinsByDate(todayStr);
    // 收集所有学员
    var userSet = {};
    for (var i = 0; i < todayCheckins.length; i++) {
      var u0 = todayCheckins[i].user || '我';
      if (!userSet[u0]) { userSet[u0] = 1; allUsers.push(u0); }
    }
    var f = _getFilter('today');

    if (todayCheckins.length === 0) {
      mainHtml = '<div class="empty-tip" style="padding:40px 0">今天还没有学员打卡</div>';
    } else {
      // 分组：学员 → 计划
      var userGroups = {};
      var userOrder = [];
      for (var i2 = 0; i2 < todayCheckins.length; i2++) {
        var c = todayCheckins[i2];
        var ukey = c.user || '我';
        if (!userGroups[ukey]) { userGroups[ukey] = { plans: {}, planOrder: [] }; userOrder.push(ukey); }
        var pkey = c.planId;
        if (!userGroups[ukey].plans[pkey]) { userGroups[ukey].plans[pkey] = { planName: c.planName, items: [] }; userGroups[ukey].planOrder.push(pkey); }
        userGroups[ukey].plans[pkey].items.push(c);
      }

      // 应用筛选
      var filteredHtml = '';
      for (var ui = 0; ui < userOrder.length; ui++) {
        var u = userOrder[ui];
        if (f.user !== 'all' && f.user !== encodeURIComponent(u)) continue;
        var ugrp = userGroups[u];
        var userBlockHtml = '';
        var userHasVisible = false;
        for (var pi = 0; pi < ugrp.planOrder.length; pi++) {
          var planId = ugrp.planOrder[pi];
          var plan = ugrp.plans[planId];
          var status = _getPlanStatus(todayStr, u, planId, encodeURIComponent(plan.planName));
          if (!_passFilter(status, f.like, f.comment)) continue;
          userHasVisible = true;
          userBlockHtml += _renderPlanBlock(todayStr, u, planId, plan, status, 'today', 't-' + planId);
        }
        if (!userHasVisible) continue;
        filteredHtml += '<div class="level1-block"><div class="level1-title">👤 ' + u + '</div>' + userBlockHtml + '</div>';
      }
      var listHtml = filteredHtml || '<div class="empty-tip" style="padding:40px 0">没有符合筛选条件的打卡</div>';
      mainHtml = _renderFilterBar('today', allUsers) + listHtml;
    }
  } else if (tab === 'all') {
    var allCheckins = App.storage.getAllCheckinsSorted();
    var dateSet = {}, userSetAll = {};
    for (var ai = 0; ai < allCheckins.length; ai++) {
      if (!dateSet[allCheckins[ai].date]) { dateSet[allCheckins[ai].date] = 1; allDates.push(allCheckins[ai].date); }
      var uu = allCheckins[ai].user || '我';
      if (!userSetAll[uu]) { userSetAll[uu] = 1; allUsers.push(uu); }
    }
    var fAll = _getFilter('all');

    if (allCheckins.length === 0) {
      mainHtml = '<div class="empty-tip" style="padding:40px 0">还没有任何打卡记录</div>';
    } else {
      // 分组：日期 → 学员 → 计划
      var dateGroups = {}, dateOrder = [];
      for (var a = 0; a < allCheckins.length; a++) {
        var d = allCheckins[a].date;
        if (!dateGroups[d]) { dateGroups[d] = {}; dateOrder.push(d); }
        var dkey = allCheckins[a].user || '我';
        if (!dateGroups[d][dkey]) { dateGroups[d][dkey] = { plans: {}, planOrder: [] }; }
        var ugrpA = dateGroups[d][dkey];
        var ppkey = allCheckins[a].planId;
        if (!ugrpA.plans[ppkey]) { ugrpA.plans[ppkey] = { planName: allCheckins[a].planName, items: [] }; ugrpA.planOrder.push(ppkey); }
        ugrpA.plans[ppkey].items.push(allCheckins[a]);
      }

      var filteredHtmlAll = '';
      for (var di = 0; di < dateOrder.length; di++) {
        var ds = dateOrder[di];
        if (fAll.date !== 'all' && fAll.date !== ds) continue;
        var users = dateGroups[ds];
        var dateBlockHtml = '';
        var dateHasVisible = false;
        var userKeys = Object.keys(users);
        for (var uk = 0; uk < userKeys.length; uk++) {
          var u2 = userKeys[uk];
          if (fAll.user !== 'all' && fAll.user !== encodeURIComponent(u2)) continue;
          var ugrp3 = users[u2];
          var userBlockHtmlAll = '';
          var userHasVisibleAll = false;
          for (var ppi = 0; ppi < ugrp3.planOrder.length; ppi++) {
            var planIdA = ugrp3.planOrder[ppi];
            var p3 = ugrp3.plans[planIdA];
            var statusA = _getPlanStatus(ds, u2, planIdA, encodeURIComponent(p3.planName));
            if (!_passFilter(statusA, fAll.like, fAll.comment)) continue;
            userHasVisibleAll = true;
            userBlockHtmlAll += _renderPlanBlock(ds, u2, planIdA, p3, statusA, 'all', 'a-' + ds + '-' + planIdA);
          }
          if (!userHasVisibleAll) continue;
          dateHasVisible = true;
          dateBlockHtml += '<div class="level2-block"><div class="level2-title">👤 ' + u2 + '</div>' + userBlockHtmlAll + '</div>';
        }
        if (!dateHasVisible) continue;
        filteredHtmlAll += '<div class="level1-block"><div class="level1-title">📅 ' + ds + '</div>' + dateBlockHtml + '</div>';
      }
      var listHtmlAll = filteredHtmlAll || '<div class="empty-tip" style="padding:40px 0">没有符合筛选条件的打卡</div>';
      mainHtml = _renderFilterBar('all', allUsers, allDates) + listHtmlAll;
    }
  } else if (tab === 'myComments') {
    var comments = App.storage.getAllCommentsSorted();
    if (comments.length === 0) {
      mainHtml = '<div class="empty-tip" style="padding:40px 0">还没有写过点评</div>';
    } else {
      for (var ci = 0; ci < comments.length; ci++) {
        var cm = comments[ci];
        mainHtml += '<div class="level1-block">' +
          '<div class="level1-title">' + cm.date + ' · 👤 ' + (cm.user || '我') + (cm.planName ? ' · ' + decodeURIComponent(cm.planName) : '') + '</div>' +
          '<div class="comment-content">' + escapeHtml(cm.content) + '</div>' +
          '<button class="comment-del-btn" style="margin-top:8px" onclick="App.views._deleteComment(\'' + cm.id + '\', \'myComments\')">🗑 删除</button>' +
          '</div>';
      }
    }
  }

  // 横幅占位
  var bannerHtml = '<div id="new-checkin-banner" style="display:none"></div>';

  appEl.innerHTML =
    '<header class="page-header">' +
    '<h1>运动打卡</h1>' +
    '<span class="role-tag">老师</span>' +
    '</header>' +
    '<main class="page-body">' +
    '<div class="tab-bar">' +
    '<div class="tab ' + (tab === 'today' ? 'active' : '') + '" onclick="App.router.go(\'teacherHome\', {tab: \'today\'})">今日打卡</div>' +
    '<div class="tab ' + (tab === 'all' ? 'active' : '') + '" onclick="App.router.go(\'teacherHome\', {tab: \'all\'})">全部打卡</div>' +
    '<div class="tab ' + (tab === 'myComments' ? 'active' : '') + '" onclick="App.router.go(\'teacherHome\', {tab: \'myComments\'})">我的评论</div>' +
    '</div>' +
    bannerHtml +
    mainHtml +
    '</main>';

  // 处理待跳转（横幅点击后重置筛选重新渲染，需滚动到目标块）
  var pending = sessionStorage.getItem('pendingJumpBlock');
  if (pending) {
    sessionStorage.removeItem('pendingJumpBlock');
    setTimeout(function () {
      var el = document.getElementById(pending);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('highlight-flash');
        setTimeout(function () { el.classList.remove('highlight-flash'); }, 1500);
      }
    }, 100);
  }

  // 启动新打卡轮询（仅 today/all）
  if (tab === 'today' || tab === 'all') {
    _initLastSeen();
    var news = _getNewCheckins(tab);
    if (news.length > 0) _renderBanner(tab, news);
    _startPolling(tab);
  }
};

// ===== 筛选 =====
App.views._applyFilter = function (tab, key, val) {
  _setFilter(tab, key, val);
  App.router.go('teacherHome', { tab: tab });
};

// ===== 横幅：新打卡检测 =====
function _getMaxCheckinTs() {
  var all = App.storage.getAllCheckins();
  var max = 0;
  for (var i = 0; i < all.length; i++) {
    if (all[i].createdAt > max) max = all[i].createdAt;
  }
  return max;
}

function _initLastSeen() {
  if (!sessionStorage.getItem('lastSeenCheckinTs')) {
    sessionStorage.setItem('lastSeenCheckinTs', String(_getMaxCheckinTs()));
  }
}

function _getNewCheckins(tab) {
  var lastTs = parseInt(sessionStorage.getItem('lastSeenCheckinTs') || '0', 10);
  var todayStr = App.schedule.ymd(new Date());
  var all = App.storage.getAllCheckins();
  var news = [];
  for (var i = 0; i < all.length; i++) {
    if (all[i].createdAt <= lastTs) continue;
    if (tab === 'today' && all[i].date !== todayStr) continue;
    news.push(all[i]);
  }
  return news;
}

function _startPolling(tab) {
  if (App._teacherPollTimer) clearInterval(App._teacherPollTimer);
  App._teacherPollTimer = setInterval(function () {
    // 离开老师主页则自动停止
    if (App.router.getCurrent() !== 'teacherHome') {
      clearInterval(App._teacherPollTimer);
      App._teacherPollTimer = null;
      return;
    }
    var news = _getNewCheckins(tab);
    if (news.length > 0) {
      _renderBanner(tab, news);
    } else {
      var banner = document.getElementById('new-checkin-banner');
      if (banner) banner.style.display = 'none';
    }
  }, 3000);
}

function _renderBanner(tab, news) {
  var banner = document.getElementById('new-checkin-banner');
  if (!banner) return;
  banner.style.display = 'block';
  banner.className = 'banner';
  var html = '<div class="banner-title">🔔 有 ' + news.length + ' 条新打卡</div>';
  html += '<div class="banner-sub">点击下方任一条可跳转到对应打卡</div>';
  html += '<div class="banner-list">';
  for (var i = 0; i < news.length; i++) {
    var n = news[i];
    var blockId = tab === 'today' ? ('t-' + n.planId) : ('a-' + n.date + '-' + n.planId);
    html += '<div class="banner-item" onclick="App.views._jumpToBlock(\'' + tab + '\', \'' + blockId + '\')">' +
      '👤 ' + (n.user || '我') + ' · ' + n.planName + ' · ' + (n.actionDesc || '（无描述）') +
      '</div>';
  }
  html += '</div>';
  banner.innerHTML = html;
}

App.views._jumpToBlock = function (tab, blockId) {
  // 更新已读时间戳，隐藏横幅
  sessionStorage.setItem('lastSeenCheckinTs', String(_getMaxCheckinTs()));
  var banner = document.getElementById('new-checkin-banner');
  if (banner) banner.style.display = 'none';
  // 重置筛选确保目标块可见
  _setFilter(tab, 'user', 'all');
  _setFilter(tab, 'like', 'all');
  _setFilter(tab, 'comment', 'all');
  if (tab === 'all') _setFilter(tab, 'date', 'all');
  // 记录待跳转，重新渲染后执行滚动+高亮
  sessionStorage.setItem('pendingJumpBlock', blockId);
  App.router.go('teacherHome', { tab: tab });
};

// ===== 点赞 / 删除 =====
// 老师快速点赞：调后端 addComment，缓存层处理去重
App.views._teacherQuickLike = async function (dateStr, userEnc, planNameEnc, planId, fromTab) {
  var user = decodeURIComponent(userEnc);
  var tab = fromTab || 'today';

  // 先查缓存是否已点赞
  var all = App.storage.getAllComments();
  for (var i = 0; i < all.length; i++) {
    if (all[i].date === dateStr && (all[i].user || '我') === user && all[i].content === '👍' && App.storage.commentMatchesPlan(all[i], planId, planNameEnc)) {
      App.state.setToast('该系列今日已点赞过啦');
      App.router.go('teacherHome', { tab: tab });
      return;
    }
  }

  try {
    await App.storage.addComment({
      date: dateStr,
      planId: planId,
      planName: decodeURIComponent(planNameEnc),
      user: user,  // storage 会反查 userId
      content: '👍'
    });
  } catch (e) {
    alert('点赞失败：' + e.message);
    return;
  }
  App.state.setToast('已点赞 👍');
  App.router.go('teacherHome', { tab: tab });
};

// 删除单条评论（点赞或文字点评），带确认框
App.views._deleteComment = async function (commentId, fromTab) {
  if (!confirm('确认删除这条评论？')) return;
  try {
    await App.storage.deleteCommentById(commentId);
  } catch (e) {
    alert('删除失败：' + e.message);
    return;
  }
  App.state.setToast('已删除');
  App.router.go('teacherHome', { tab: fromTab || 'today' });
};

// ===== 一键点赞 =====
// 遍历当前可见的所有学员×计划组合，未点赞的逐一点赞
App.views._quickLikeAll = async function (tab) {
  var todayStr = App.schedule.ymd(new Date());
  var allCheckins = tab === 'today'
    ? App.storage.getCheckinsByDate(todayStr)
    : App.storage.getAllCheckinsSorted();

  if (!allCheckins || allCheckins.length === 0) {
    App.state.setToast('还没有打卡记录');
    return;
  }

  // 收集所有 (user, planId, planName, date) 组合
  var combos = {};
  for (var i = 0; i < allCheckins.length; i++) {
    var c = allCheckins[i];
    var u = c.user || '我';
    var key = (c.date || todayStr) + '|' + u + '|' + c.planId;
    if (!combos[key]) combos[key] = { date: c.date || todayStr, user: u, planId: c.planId, planName: c.planName };
  }

  // 筛选未点赞的
  var allCms = App.storage.getAllComments();
  var toLike = [];
  for (var k in combos) {
    var combo = combos[k];
    var liked = false;
    for (var ci = 0; ci < allCms.length; ci++) {
      var cm = allCms[ci];
      if (cm.date !== combo.date) continue;
      if ((cm.user || '我') !== combo.user) continue;
      if (cm.content !== '👍') continue;
      if (!App.storage.commentMatchesPlan(cm, combo.planId, encodeURIComponent(combo.planName))) continue;
      liked = true;
      break;
    }
    if (!liked) toLike.push(combo);
  }

  if (toLike.length === 0) {
    App.state.setToast('全部已点赞 👍');
    _setQuickLikeBtnDone();
    return;
  }

  if (!confirm('确认点赞这 ' + toLike.length + ' 项未点赞的打卡？')) return;

  var successCount = 0;
  for (var li = 0; li < toLike.length; li++) {
    var t = toLike[li];
    try {
      await App.storage.addComment({
        date: t.date,
        planId: t.planId,
        planName: t.planName,
        user: t.user,
        content: '👍'
      });
      successCount++;
    } catch (e) {
      // 某个失败不影响其他
    }
  }

  App.state.setToast('一键点赞完成 ✅ ' + successCount + ' 项');
  _setQuickLikeBtnDone();
  // 同时把页面上所有点赞按钮的状态更新为已赞（乐观更新）
  var pendingLikes = document.querySelectorAll('.like-btn:not(.liked)');
  for (var pl = 0; pl < pendingLikes.length; pl++) {
    pendingLikes[pl].classList.add('liked');
    pendingLikes[pl].textContent = '👍 已赞';
  }
};

// 一键点赞按钮 → 变灰 + 显示"已全部点赞"
function _setQuickLikeBtnDone() {
  var btn = document.querySelector('.quick-like-all-btn');
  if (!btn) return;
  btn.disabled = true;
  btn.textContent = '✅ 已全部点赞';
  btn.classList.add('done');
  btn.style.cursor = 'default';
}
