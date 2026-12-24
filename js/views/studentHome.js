// 学员主页
App.views = App.views || {};

// 计划状态文案
var _PLAN_STATUS_TEXT = {
  not_started: '未开始',
  active: '进行中',
  done: '已完成',
  expired: '已到期'
};

// 汇总已通过「再练一次」创建新计划的来源 id
App.views._recreatedPlanIds = function (plans) {
  var ids = {};
  for (var i = 0; i < plans.length; i++) {
    if (plans[i].recreatedFrom) ids[plans[i].recreatedFrom] = true;
  }
  return ids;
};

// 单个计划卡片（首页与「我的-往期计划」共用）
App.views._planCardHtml = function (p, recreatedPlanIds) {
  var repeatBtnHtml = '';
  if (p.status === 'expired') {
    if (recreatedPlanIds[p.id]) {
      repeatBtnHtml = '<span class="plan-recreated-label">已创建新计划</span>';
    } else {
      repeatBtnHtml = '<button type="button" class="plan-repeat-btn" onclick="App.router.go(\'createPlan\', {copyFrom: \'' + p.id + '\'})">再练一次</button>';
    }
  }

  var cardHtml =
    '<div class="plan-card">' +
    '  <div class="plan-name">' + p.name + '</div>' +
    '  <div class="plan-meta">' +
    '    <span>动作 ' + p.actions.length + ' 个</span>' +
    '    <span class="plan-status-wrap">' +
    '      <span class="plan-status status-' + p.status + '">' + (_PLAN_STATUS_TEXT[p.status] || '') + '</span>' +
    repeatBtnHtml +
    '    </span>' +
    '  </div>';

  // 未开始：显示开始按钮（点击后开始并跳转到该计划的今日打卡页）
  if (p.status === 'not_started') {
    cardHtml += '<button class="secondary-btn" onclick="App.views._startPlan(\'' + p.id + '\')">开始打卡</button>';
  }

  // 进行中：显示继续打卡按钮
  if (p.status === 'active') {
    cardHtml += '<button class="secondary-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + p.id + '\'})">继续打卡</button>';
  }

  // 修改 / 删除（已到期项目不再提供修改，只能再练一次或删除）
  cardHtml += '<div class="plan-card-actions">' +
    (p.status !== 'expired' ? '<span class="plan-edit-btn" onclick="App.router.go(\'createPlan\', {planId: \'' + p.id + '\'})">修改</span>' : '') +
    '<span class="plan-del-btn" onclick="App.views._deletePlan(\'' + p.id + '\', \'' + p.name.replace(/'/g, '') + '\')">删除</span>' +
  '</div>';

  return cardHtml + '</div>';
};

App.views.studentHome = function () {
  var appEl = document.getElementById('app');
  var plans = App.storage.getAll();

  // 频率摘要
  var weekdays = ['一', '二', '三', '四', '五', '六', '日'];
  function freqText(f) {
    if (!f) return '';
    if (f.type === 'daily') return '每天';
    if (f.type === 'weekly_count') return '每周' + f.count + '次';
    if (f.type === 'weekly_days') return '每周' + f.days.map(function (d) { return weekdays[d - 1]; }).join('、');
    if (f.type === 'interval') return '每隔' + f.days + '天';
    return '';
  }

  // 计算某个计划今天该练的动作
  function todayDueActions(plan) {
    if (plan.status !== 'active') return [];
    var start = new Date(plan.startedAt);
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var due = [];
    for (var i = 0; i < plan.actions.length; i++) {
      if (App.schedule.isDueWithStart(plan.actions[i], today, start)) {
        due.push(plan.actions[i]);
      }
    }
    return due;
  }

  // 已通过「再练一次」创建新计划的来源 id
  var recreatedPlanIds = App.views._recreatedPlanIds(plans);

  // 当前计划与往期计划分组展示
  var listHtml = '';
  var expiredCards = [];
  if (plans.length === 0) {
    listHtml = '<div class="empty-tip">暂无计划，点击上方按钮创建</div>';
  } else {
    for (var i = 0; i < plans.length; i++) {
      var p = plans[i];
      var cardHtml = App.views._planCardHtml(p, recreatedPlanIds);
      if (p.status === 'expired') expiredCards.push(cardHtml);
      else listHtml += cardHtml;
    }
  }

  // 首页往期计划最多预览 3 条，超过后提示去「我的-往期计划」查看
  var ARCHIVE_PREVIEW_LIMIT = 3;
  var expiredListHtml = expiredCards.slice(0, ARCHIVE_PREVIEW_LIMIT).join('');
  var archiveMoreTipHtml = expiredCards.length > ARCHIVE_PREVIEW_LIMIT
    ? '<div class="archive-more-tip">需要查看更多往期计划请前往我的-往期计划查看</div>'
    : '';

  // 检测新点评（老师→学员方向）
  var user = App.storage.getCurrentUser();
  var allCms = App.storage.getCommentsByUser(user);
  var lastSeenTs = App.state.getLastSeenCommentTs();
  var newCms = [];
  for (var ni = 0; ni < allCms.length; ni++) {
    if (allCms[ni].createdAt > lastSeenTs) newCms.push(allCms[ni]);
  }
  var bannerHtml = '';
  if (newCms.length > 0) {
    // 汇总：按计划系列分组
    var grpMap = {}, grpOrder = [];
    for (var ng = 0; ng < newCms.length; ng++) {
      var nc = newCms[ng];
      var npname = nc.planName ? decodeURIComponent(nc.planName) : '';
      if (!grpMap[npname]) { grpMap[npname] = 0; grpOrder.push(npname); }
      grpMap[npname]++;
    }
    var subText = '';
    for (var gi = 0; gi < grpOrder.length; gi++) {
      if (gi > 0) subText += '、';
      subText += grpOrder[gi] + ' ' + grpMap[grpOrder[gi]] + '条';
    }
    // 直接跳到"老师点评"页面（学生的语义就是"看点评"，不要绕今日打卡）
    var jumpClick = "App.router.go('studentComments')";
    bannerHtml = '<div class="banner" onclick="' + jumpClick + '">' +
      '<div class="banner-title">🔔 老师有 ' + newCms.length + ' 条新点评</div>' +
      '<div class="banner-sub">' + subText + ' · 点击查看</div>' +
      '</div>';
  }

  // ======== 打卡日历 ========
  // 月份状态：sessionStorage 持久化切月
  var calRaw = sessionStorage.getItem('studentCalendarMonth');
  var calYear, calMonthInt;
  if (calRaw) {
    var calParts = calRaw.split('-');
    calYear = parseInt(calParts[0], 10);
    calMonthInt = parseInt(calParts[1], 10) - 1;
  } else {
    var _now = new Date();
    calYear = _now.getFullYear();
    calMonthInt = _now.getMonth();
  }
  // 展开状态：折叠态只显示 星期头 + 2 行日期；展开态显示全月
  var calExpanded = sessionStorage.getItem('studentCalendarExpanded') === '1';

  var _wdays = ['日', '一', '二', '三', '四', '五', '六'];
  var _todayStr = App.schedule.ymd(new Date());
  var _firstDay = new Date(calYear, calMonthInt, 1);
  var _daysInMonth = new Date(calYear, calMonthInt + 1, 0).getDate();
  var _firstWd = _firstDay.getDay(); // 0=日

  // 分组 checkins：key='YYYY-MM-DD', value=array of planName（去重）
  var _allCks = App.storage.getAllCheckins();
  var _dayPlansMap = {};
  for (var ci = 0; ci < _allCks.length; ci++) {
    var _ck = _allCks[ci];
    if (!_ck.date) continue;
    var _cp = _ck.date.split('-');
    if (parseInt(_cp[0], 10) !== calYear || parseInt(_cp[1], 10) - 1 !== calMonthInt) continue;
    if (!_dayPlansMap[_ck.date]) _dayPlansMap[_ck.date] = [];
    if (_dayPlansMap[_ck.date].indexOf(_ck.planName) === -1) {
      _dayPlansMap[_ck.date].push(_ck.planName);
    }
  }

  function _truncateName(name) {
    if (!name) return '';
    return name.length > 4 ? name.slice(0, 4) + '…' : name;
  }

  // 拼日历 HTML
  var _calHtml = '<div class="calendar-wrap">' +
    '<div class="calendar-header">' +
      '<button class="cal-nav-btn" onclick="App.views._navCalendar(-1)">‹</button>' +
      '<div class="cal-title">' + calYear + ' 年 ' + (calMonthInt + 1) + ' 月</div>' +
      '<button class="cal-nav-btn" onclick="App.views._navCalendar(1)">›</button>' +
    '</div>' +
    '<div class="cal-scroll' + (calExpanded ? ' cal-expanded' : '') + '">' +
    '<div class="calendar-grid">' +
      // 星期头
      '<div class="cal-cell cal-wd">日</div>' +
      '<div class="cal-cell cal-wd">一</div>' +
      '<div class="cal-cell cal-wd">二</div>' +
      '<div class="cal-cell cal-wd">三</div>' +
      '<div class="cal-cell cal-wd">四</div>' +
      '<div class="cal-cell cal-wd">五</div>' +
      '<div class="cal-cell cal-wd">六</div>';

  // 前面的空白天
  for (var e = 0; e < _firstWd; e++) {
    _calHtml += '<div class="cal-cell cal-empty"></div>';
  }
  // 日期方块
  for (var d = 1; d <= _daysInMonth; d++) {
    var padM = (calMonthInt + 1 < 10) ? '0' : '';
    var padD = (d < 10) ? '0' : '';
    var dateKey = calYear + '-' + padM + (calMonthInt + 1) + '-' + padD + d;
    var plans = _dayPlansMap[dateKey];
    var hasCheckin = plans && plans.length > 0;
    var isToday = dateKey === _todayStr;
    var cls = 'cal-cell cal-day';
    if (hasCheckin) cls += ' cal-done';
    if (isToday) cls += ' cal-today';
    _calHtml += '<div class="' + cls + '">' +
      '<div class="cal-day-num">' + d + '</div>';
    if (hasCheckin) {
      _calHtml += '<div class="cal-day-plans">';
      for (var pi = 0; pi < plans.length; pi++) {
        _calHtml += '<span class="cal-plan-tag">' + _truncateName(plans[pi]) + '</span>';
      }
      _calHtml += '</div>';
    }
    _calHtml += '</div>';
  }
  _calHtml += '</div>' + // calendar-grid 闭
    // 渐隐遮罩放 cal-scroll 内部，只裁日历 grid，不影响外部 toggle/legend
    (calExpanded ? '' : '<div class="cal-fade"></div>') +
    '</div>' + // cal-scroll 闭
    // 展开/收起按钮
    '<div class="cal-toggle">' +
      '<button class="cal-toggle-btn" onclick="App.views._toggleCalendarExpand()">' +
      (calExpanded ? '收起全部 ▲' : '下拉显示全部 ▼') +
      '</button>' +
    '</div>' +
    '<div class="cal-legend">' +
      '<span class="cal-legend-dot cal-legend-done"></span> 已打卡' +
      '<span class="cal-legend-dot cal-legend-empty"></span> 未打卡' +
    '</div>' +
    '</div>'; // calendar-wrap 闭

  // ======== 往期计划折叠（默认收起） ========
  var archiveExpanded = sessionStorage.getItem('studentArchiveExpanded') === '1';
  var archiveTitleHtml = expiredListHtml
    ? '<h2 class="section-title section-toggle" onclick="App.views._toggleArchiveExpand()">' +
      '  <span>往期计划</span>' +
      '  <span class="section-arrow' + (archiveExpanded ? ' is-open' : '') + '">▾</span>' +
      '</h2>'
    : '';

  appEl.innerHTML =
    '<header class="page-header">' +
    '  <h1>运动打卡</h1>' +
    '  <span class="role-tag">学员</span>' +
    '</header>' +
    '<main class="page-body">' +
    bannerHtml +
    _calHtml +
    '  <div class="home-actions">' +
    '    <button class="primary-btn" onclick="App.router.go(\'createPlan\')">+ 创建打卡计划</button>' +
    '  </div>' +
    '  <h2 class="section-title">我的计划</h2>' +
    (listHtml || '<div class="empty-tip">暂无当前计划</div>') +
    archiveTitleHtml +
    (archiveExpanded ? expiredListHtml + archiveMoreTipHtml : '') +
    '</main>';

  var toast = App.state.getToast();
  if (toast) {
    var div = document.createElement('div');
    div.className = 'toast';
    div.textContent = toast;
    document.body.appendChild(div);
    setTimeout(function () {
      div.style.opacity = '0';
      setTimeout(function () { div.remove(); }, 300);
    }, 2000);
  }
};

// 日历切月：delta=-1 上月, +1 下月
App.views._navCalendar = function (delta) {
  var raw = sessionStorage.getItem('studentCalendarMonth');
  var y, m;
  if (raw) {
    var parts = raw.split('-');
    y = parseInt(parts[0], 10);
    m = parseInt(parts[1], 10);
  } else {
    var n = new Date();
    y = n.getFullYear();
    m = n.getMonth() + 1;
  }
  m += delta;
  if (m < 1) { m = 12; y -= 1; }
  if (m > 12) { m = 1; y += 1; }
  sessionStorage.setItem('studentCalendarMonth', y + '-' + (m < 10 ? '0' + m : m));
  App.views.studentHome();
};

// 日历展开/收起
App.views._toggleCalendarExpand = function () {
  var raw = sessionStorage.getItem('studentCalendarExpanded');
  var expanded = raw !== '1'; // 取反
  sessionStorage.setItem('studentCalendarExpanded', expanded ? '1' : '0');
  App.views.studentHome();
};

// 往期计划展开/收起（默认收起）
App.views._toggleArchiveExpand = function () {
  var expanded = sessionStorage.getItem('studentArchiveExpanded') !== '1';
  sessionStorage.setItem('studentArchiveExpanded', expanded ? '1' : '0');
  App.views.studentHome();
};

// 开始打卡：以今天为开始日，状态置为进行中，并跳转到该计划的今日打卡页
App.views._startPlan = async function (planId) {
  try {
    await App.storage.update(planId, function (plan) {
      plan.status = 'active';
      plan.startedAt = new Date().getTime();
    });
  } catch (e) {
    alert('操作失败：' + e.message);
    return;
  }
  App.router.go('todayCheckin', { planId: planId });
};

// 删除计划：确认后删除计划及关联打卡/点评
App.views._deletePlan = async function (planId, name) {
  if (!confirm('确定删除「' + name + '」及其全部打卡和点评？此操作不可恢复。')) return;
  try {
    await App.storage.deletePlan(planId);
  } catch (e) {
    alert('删除失败：' + e.message);
    return;
  }
  App.state.setToast('已删除「' + name + '」');
  App.router.go('studentHome');
};
