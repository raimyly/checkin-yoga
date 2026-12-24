// 我的 - 往期计划（全部已到期计划）
App.views = App.views || {};

App.views.archivePlans = function () {
  var appEl = document.getElementById('app');
  var plans = App.storage.getAll();
  var recreatedPlanIds = App.views._recreatedPlanIds(plans);

  var listHtml = '';
  var count = 0;
  for (var i = 0; i < plans.length; i++) {
    if (plans[i].status !== 'expired') continue;
    listHtml += App.views._planCardHtml(plans[i], recreatedPlanIds);
    count++;
  }
  if (count === 0) {
    listHtml = '<div class="empty-tip">暂无往期计划</div>';
  }

  appEl.innerHTML =
    '<header class="page-header">' +
    '  <button class="back-btn" onclick="App.router.go(\'studentProfile\')">返回</button>' +
    '  <h1>往期计划</h1>' +
    '  <span style="width:40px"></span>' +
    '</header>' +
    '<main class="page-body">' +
    listHtml +
    '</main>';
};
