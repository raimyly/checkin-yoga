// 老师点评页：针对某学员当日整条打卡写点评
App.views = App.views || {};

App.views.teacherReview = function (params) {
  var appEl = document.getElementById('app');
  var params = params || App.router.getParams();
  var dateStr = params.date;
  var planName = params.planName ? decodeURIComponent(params.planName) : '';
  var user = params.user ? decodeURIComponent(params.user) : '我';
  var planId = params.planId;
  // 来源 tab：点评完后回到来源页（默认 today）
  var fromTab = params.fromTab || 'today';

  if (!dateStr) {
    appEl.innerHTML = '<div class="empty-tip">缺少日期参数</div>';
    return;
  }

  var checkins = App.storage.getCheckinsByDate(dateStr, user);
  if (planId) {
    checkins = checkins.filter(function (c) { return c.planId === planId; });
  }
  // 只查找"文字点评"（非👍）作为已点评的记录，👍和文字独立；按 planId 隔离
  var existing = null;
  var allCms = App.storage.getAllComments();
  for (var cmi = 0; cmi < allCms.length; cmi++) {
    var c = allCms[cmi];
    if (c.date === dateStr && (c.user || '我') === user && c.content !== '👍' && c.content && c.content.trim().length > 0 && App.storage.commentMatchesPlan(c, planId, encodeURIComponent(planName))) {
      existing = c;
      break;
    }
  }
  var initContent = existing ? existing.content : '';

  function render() {
    var listHtml = '';
    if (checkins.length === 0) {
      listHtml = '<div class="empty-tip" style="padding:20px 0">该日无打卡</div>';
    } else {
      listHtml = '<div class="level1-block">' +
        '  <div class="level1-title">👤 ' + user + ' · ' + dateStr + ' 打卡内容</div>';
      // 按计划分组
      var pgroups = {}; var porder = [];
      for (var i = 0; i < checkins.length; i++) {
        var c = checkins[i];
        var pk = c.planId;
        if (!pgroups[pk]) { pgroups[pk] = { name: c.planName, items: [] }; porder.push(pk); }
        pgroups[pk].items.push(c);
      }
      for (var pi = 0; pi < porder.length; pi++) {
        var grp = pgroups[porder[pi]];
        listHtml += '<div class="level2-block"><div class="level2-title">' + grp.name + '</div>';
        for (var j = 0; j < grp.items.length; j++) {
          var cc = grp.items[j];
          listHtml +=
            '<div class="checkin-item">' +
            '  <div class="checkin-check">✓</div>' +
            '  <div class="checkin-main">' +
            '    <div class="checkin-desc">' + (cc.actionDesc || '（无描述）') + '</div>' +
            '    <div class="checkin-freq">练习 ' + cc.durationMinutes + ' 分钟</div>' +
            _renderMedia(cc.mediaDataUrl) +
            '  </div>' +
            '</div>';
        }
        listHtml += '</div>';
      }
      listHtml += '</div>';
    }

    appEl.innerHTML =
      '<header class="page-header">' +
      '  <button class="back-btn" onclick="App.router.go(\'teacherHome\', {tab: \'' + fromTab + '\'})">返回</button>' +
      '  <h1>写点评</h1>' +
      '  <span style="width:40px"></span>' +
      '</header>' +
      '<main class="page-body">' +
      listHtml +
      '  <div class="level1-block">' +
      '    <div class="level1-title">点评内容' + (existing ? '（已点评，可修改）' : '') + '</div>' +
      '    <textarea id="comment-text" class="form-input" rows="5" placeholder="请输入对该学员当日打卡的点评">' + initContent + '</textarea>' +
      '  </div>' +
      '<button class="primary-btn" onclick="App.views._submitComment(\'' + dateStr + '\', \'' + encodeURIComponent(planName) + '\', \'' + encodeURIComponent(user) + '\', \'' + fromTab + '\', \'' + planId + '\')">' + (existing ? '更新点评' : '提交点评') + '</button>' +
      '  <button class="secondary-btn" style="margin-top:8px" onclick="App.router.go(\'teacherHome\', {tab: \'' + fromTab + '\'})">返回</button>' +
      '</main>';
  }

  App.views._submitComment = function (dateStr, planNameEnc, userEnc, fromTab, planId) {
    var ta = document.getElementById('comment-text');
    var content = ta.value.trim();
    if (!content) { alert('请填写点评内容'); return; }
    var all = App.storage.getAllComments();
    var user = userEnc ? decodeURIComponent(userEnc) : '我';
    var filtered = [];
    var replaced = false;
    for (var i = 0; i < all.length; i++) {
      // 只替换该计划下已有的"文字点评"（非👍），保留👍和其他计划的点评
      if (all[i].date === dateStr && (all[i].user || '我') === user && all[i].content !== '👍' && App.storage.commentMatchesPlan(all[i], planId, planNameEnc)) {
        if (!replaced) {
          filtered.push({
            id: all[i].id,
            date: dateStr,
            planId: planId,
            planName: planNameEnc,
            user: user,
            content: content,
            createdAt: all[i].createdAt
          });
          replaced = true;
        }
      } else {
        filtered.push(all[i]);
      }
    }
    if (!replaced) {
      filtered.push({
        id: 'cm_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        date: dateStr,
        planId: planId,
        planName: planNameEnc,
        user: user,
        content: content,
        createdAt: Date.now()
      });
    }
    localStorage.setItem('comments', JSON.stringify(filtered));

    App.state.setToast('点评已保存');
    App.router.go('teacherHome', { tab: fromTab || 'today' });
  };

  render();
};
