// 今日打卡列表：展示计划内所有动作，今天该练的高亮，不该练的灰显可点看提示
App.views = App.views || {};

App.views.todayCheckin = function (params) {
  var appEl = document.getElementById('app');
  var params = params || App.router.getParams();
  var focusPlanId = params.planId;
  var plans = App.storage.getAllPlans();
  var today = new Date();
  var todayStr = App.schedule.ymd(today);

  var weekdays = ['一', '二', '三', '四', '五', '六', '日'];
  function freqText(f) {
    if (!f) return '';
    if (f.type === 'daily') return '每天';
    if (f.type === 'weekly_count') return '每周' + f.count + '次';
    if (f.type === 'weekly_days') return '每周' + f.days.map(function (d) { return weekdays[d - 1]; }).join('、');
    if (f.type === 'interval') return '每隔' + f.days + '天';
    return '';
  }

  // 展示进行中计划的**全部动作**（若指定 planId 则只看该计划）
  // 状态：due（今日该练待打卡）/done（今日已打卡）/skip（今日无需练）
  var groups = [];
  for (var i = 0; i < plans.length; i++) {
    var p = plans[i];
    if (p.status !== 'active') continue;
    if (focusPlanId && p.id !== focusPlanId) continue;
    if (!App.schedule.isWithinPeriod(new Date(p.startedAt), p.period)) continue;
    var start = new Date(p.startedAt);
    var actionList = [];
    for (var j = 0; j < p.actions.length; j++) {
      var act = p.actions[j];
      var due = App.schedule.isDueWithStart(act, today, start);
      var done = App.storage.isActionCheckedToday(p.id, act.id, todayStr);
      var status = done ? 'done' : (due ? 'due' : 'skip');
      actionList.push({ action: act, status: status });
    }
    if (actionList.length > 0) {
      groups.push({ plan: p, actions: actionList });
    }
  }

  var mainHtml = '';
  var maxCommentTs = 0;
  if (groups.length === 0) {
    mainHtml = '<div class="empty-tip" style="padding:40px 0">今日无计划中的动作</div>';
  } else {
    var user = App.storage.getCurrentUser();
    for (var g = 0; g < groups.length; g++) {
      var grp = groups[g];
      var planBlockId = 's-plan-' + grp.plan.id;
      var grpHtml =
        '<div class="level1-block" id="' + planBlockId + '">' +
        '  <div class="level1-title">' + grp.plan.name + '</div>';
      for (var a = 0; a < grp.actions.length; a++) {
        var item = grp.actions[a];
        var st = item.status;
        var cls = 'checkin-item ' + (st === 'done' ? 'done' : (st === 'skip' ? 'skip' : ''));
        var onclick = '';
        if (st === 'due') {
          onclick = "onclick=\"App.router.go('actionCheckin', {planId: '" + grp.plan.id + "', actionId: '" + item.action.id + "'})\"";
        } else if (st === 'skip') {
          onclick = "onclick=\"App.router.go('actionCheckin', {planId: '" + grp.plan.id + "', actionId: '" + item.action.id + "', skip: '1'})\"";
        }
        grpHtml +=
          '<div class="' + cls + '" ' + onclick + '>' +
          '  <div class="checkin-check">' +
          (st === 'done' ? '✓' : (st === 'skip' ? '—' : '')) +
          '</div>' +
          '  <div class="checkin-main">' +
          '    <div class="checkin-desc">' + (item.action.desc || '（无描述）') + '</div>' +
          '    <div class="checkin-freq">' + freqText(item.action.frequency) + '</div>' +
          '    <div class="checkin-tag tag-' + st + '">' +
          (st === 'done' ? '今日已打卡' : (st === 'skip' ? '今日无需打卡' : '今日待练')) +
          '</div>' +
          '  </div>' +
          '  <div class="checkin-arrow">' + ((st === 'done') ? '' : '›') + '</div>' +
          '</div>';
      }
      // 内联显示老师对该计划今日的点评
      var planCms = App.storage.getCommentsByUserPlan(todayStr, user, grp.plan.id, encodeURIComponent(grp.plan.name));
      if (planCms.length > 0) {
        grpHtml += '<div class="comment-area"><div class="comment-area-title">老师点评</div>';
        for (var ci = 0; ci < planCms.length; ci++) {
          var pc = planCms[ci];
          if (pc.createdAt > maxCommentTs) maxCommentTs = pc.createdAt;
          grpHtml += '<div class="comment-row">' +
            '<span class="comment-avatar">师</span>' +
            '<div class="comment-bubble">' + (pc.content === '👍' ? '👍' : escapeHtml(pc.content)) + '</div>' +
            '</div>';
        }
        grpHtml += '</div>';
      }
      grpHtml += '</div>';
      mainHtml += grpHtml;
    }
  }

  appEl.innerHTML =
    '<header class="page-header">' +
    '  <button class="back-btn" onclick="App.router.go(\'studentHome\')">返回</button>' +
    '  <h1>今日打卡</h1>' +
    '  <span style="width:40px"></span>' +
    '</header>' +
    '<main class="page-body">' +
    '  <div class="today-date">' + todayStr + '</div>' +
    mainHtml +
    '</main>';

  // 查看今日打卡页时，把今日点评标记为已读
  if (maxCommentTs > 0) {
    var prev = parseInt(sessionStorage.getItem('studentLastSeenCommentTs') || '0', 10);
    if (maxCommentTs > prev) {
      sessionStorage.setItem('studentLastSeenCommentTs', String(maxCommentTs));
    }
  }

  // 待跳转高亮（从横幅点入）
  var jump = App.state.pendingJumpBlock;
  if (jump) {
    setTimeout(function () {
      var el = document.getElementById(jump);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('highlight-flash');
        setTimeout(function () { el.classList.remove('highlight-flash'); }, 1500);
      }
    }, 120);
    App.state.pendingJumpBlock = null;
  }
};
