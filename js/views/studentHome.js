// 学员主页
App.views = App.views || {};

App.views.studentHome = function () {
  var appEl = document.getElementById('app');
  var plans = App.storage.getAll();

  var statusMap = {
    not_started: '未开始',
    active: '进行中',
    done: '已完成'
  };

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

  // 计划列表
  var listHtml = '';
  if (plans.length === 0) {
    listHtml = '<div class="empty-tip">暂无计划，点击上方按钮创建</div>';
  } else {
    for (var i = 0; i < plans.length; i++) {
      var p = plans[i];
      var cardHtml =
        '<div class="plan-card">' +
        '  <div class="plan-name">' + p.name + '</div>' +
        '  <div class="plan-meta">' +
        '    <span>动作 ' + p.actions.length + ' 个</span>' +
        '    <span class="plan-status status-' + p.status + '">' + (statusMap[p.status] || '') + '</span>' +
        '  </div>';

      // 未开始：显示开始按钮（点击后开始并跳转到该计划的今日打卡页）
      if (p.status === 'not_started') {
        cardHtml += '<button class="secondary-btn" onclick="App.views._startPlan(\'' + p.id + '\')">开始打卡</button>';
      }

      // 进行中：显示继续打卡按钮
      if (p.status === 'active') {
        cardHtml += '<button class="secondary-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + p.id + '\'})">继续打卡</button>';
      }

      // 修改 / 删除（小文字按钮，放右上角，避免和打卡大按钮混淆）
      cardHtml += '<div class="plan-card-actions">' +
        '<span class="plan-edit-btn" onclick="App.router.go(\'createPlan\', {planId: \'' + p.id + '\'})">修改</span>' +
        '<span class="plan-del-btn" onclick="App.views._deletePlan(\'' + p.id + '\', \'' + p.name.replace(/'/g, '') + '\')">删除</span>' +
      '</div>';

      cardHtml += '</div>';
      listHtml += cardHtml;
    }
  }

  // 检测新点评（老师→学员方向）
  var user = App.storage.getCurrentUser();
  var allCms = App.storage.getCommentsByUser(user);
  var lastSeenTs = parseInt(sessionStorage.getItem('studentLastSeenCommentTs') || '0', 10);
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
    // 跳转到最新点评所在的计划块（按 createdAt 倒序，第一条就是最新）
    var firstC = newCms[0];
    var targetPlanId = firstC.planId || '';
    var jumpClick = targetPlanId
      ? "App.views._studentJumpToPlan('" + targetPlanId + "')"
      : "App.router.go('todayCheckin')";
    bannerHtml = '<div class="banner" onclick="' + jumpClick + '">' +
      '<div class="banner-title">🔔 老师有 ' + newCms.length + ' 条新点评</div>' +
      '<div class="banner-sub">' + subText + ' · 点击查看</div>' +
      '</div>';
  }

  appEl.innerHTML =
    '<header class="page-header">' +
    '  <h1>运动打卡</h1>' +
    '  <span class="role-tag">学员</span>' +
    '</header>' +
    '<main class="page-body">' +
    bannerHtml +
    '  <div class="home-actions">' +
    '    <button class="primary-btn" onclick="App.router.go(\'createPlan\')">+ 创建打卡计划</button>' +
    '    <div class="btn-group" style="margin-top:8px">' +
    '      <button class="secondary-btn" style="margin:0" onclick="App.router.go(\'todayCheckin\')">📋 今日打卡</button>' +
    '      <button class="secondary-btn" style="margin:0" onclick="App.router.go(\'studentComments\')">💬 老师点评</button>' +
    '    </div>' +
    '  </div>' +
    '  <h2 class="section-title">我的计划</h2>' +
    listHtml +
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

// 点击横幅：跳转今日打卡并滚动到对应计划块并高亮
App.views._studentJumpToPlan = function (planId) {
  App.state.pendingJumpBlock = 's-plan-' + planId;
  App.router.go('todayCheckin');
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
