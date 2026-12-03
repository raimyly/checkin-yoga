// 单个动作打卡页：填练习时长 + 可选上传动作照片/视频
App.views = App.views || {};

App.views.actionCheckin = function (params) {
  var appEl = document.getElementById('app');
  var params = params || App.router.getParams();
  var planId = params.planId;
  var actionId = params.actionId;
  var isSkip = params.skip === '1';
  var plan = App.storage.getPlanById(planId);
  var action = plan ? App.storage.getActionById(planId, actionId) : null;

  if (!plan || !action) {
    appEl.innerHTML =
      '<header class="page-header">' +
      '  <button class="back-btn" onclick="App.router.go(\'todayCheckin\')">返回</button>' +
      '  <h1>动作打卡</h1>' +
      '  <span style="width:40px"></span>' +
      '</header>' +
      '<main class="page-body"><div class="empty-tip" style="padding:40px 0">找不到动作</div>' +
      '<button class="primary-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + (planId || '') + '\'})">返回今日打卡</button></main>';
    return;
  }

  var weekdays = ['一', '二', '三', '四', '五', '六', '日'];
  function freqText(f) {
    if (!f) return '';
    if (f.type === 'daily') return '每天';
    if (f.type === 'weekly_count') return '每周' + f.count + '次';
    if (f.type === 'weekly_days') return '每周' + f.days.map(function (d) { return weekdays[d - 1]; }).join('、');
    if (f.type === 'interval') return '每隔' + f.days + '天';
    return '';
  }

  var todayStr = App.schedule.ymd(new Date());
  var alreadyChecked = App.storage.isActionCheckedToday(planId, actionId, todayStr);
  // forceCheckin：今日无需打卡但仍想打卡时，绕过 skip 拦截
  var forceCheckin = false;
  var pendingMedia = null;

  // —— 所有函数定义提前，确保任何分支下按钮回调都能找到 —— //

  // 点击「仍要打卡」：置 forceCheckin，进入正常打卡表单
  App.views._forceCheckin = function () {
    forceCheckin = true;
    render();
  };

  App.views._onCheckinMedia = function (inputEl) {
    var file = inputEl.files && inputEl.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      pendingMedia = e.target.result;
      render();
    };
    reader.readAsDataURL(file);
  };

  App.views._submitCheckin = async function (planId, actionId) {
    var durEl = document.getElementById('duration');
    var duration = parseInt(durEl.value, 10);
    if (!duration || duration < 1) {
      alert('请填写正确的练习时长');
      return;
    }
    var plan = App.storage.getPlanById(planId);
    var action = App.storage.getActionById(planId, actionId);
    try {
      await App.storage.addCheckin({
        planId: planId,
        planName: plan ? plan.name : '',
        actionId: actionId,
        actionDesc: action ? action.desc : '',
        durationMinutes: duration,
        mediaDataUrl: pendingMedia,
        date: App.schedule.ymd(new Date())
      });
    } catch (e) {
      alert('打卡失败：' + e.message);
      return;
    }
    App.state.setToast('打卡成功');
    App.router.go('todayCheckin', { planId: planId });
  };

  function renderSkipPage() {
    appEl.innerHTML =
      '<header class="page-header">' +
      '  <button class="back-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回</button>' +
      '  <h1>动作打卡</h1>' +
      '  <span style="width:40px"></span>' +
      '</header>' +
      '<main class="page-body">' +
      '  <div class="level1-block">' +
      '    <div class="level1-title">动作参考</div>' +
      '    <div class="ref-desc">' + (action.desc || '（无描述）') + '</div>' +
      '    <div class="ref-freq">' + freqText(action.frequency) + '</div>' +
      (action.mediaDataUrl ?
        '    <img class="ref-img" src="' + action.mediaDataUrl + '">' :
        '    <div class="empty-tip" style="padding:10px 0">无参考图</div>') +
      '  </div>' +
      '  <div class="skip-box">今日无需打卡</div>' +
      '  <button class="primary-btn" onclick="App.views._forceCheckin()">仍要打卡</button>' +
      '  <button class="secondary-btn" style="margin-top:8px" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回今日打卡</button>' +
      '</main>';
  }

  function render() {
    appEl.innerHTML =
      '<header class="page-header">' +
      '  <button class="back-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回</button>' +
      '  <h1>动作打卡</h1>' +
      '  <span style="width:40px"></span>' +
      '</header>' +
      '<main class="page-body">' +

      '  <div class="level1-block">' +
      '    <div class="level1-title">动作参考</div>' +
      '    <div class="ref-desc">' + (action.desc || '（无描述）') + '</div>' +
      '    <div class="ref-freq">' + freqText(action.frequency) + '</div>' +
      (action.mediaDataUrl ?
        '    <img class="ref-img" src="' + action.mediaDataUrl + '">' :
        '    <div class="empty-tip" style="padding:10px 0">无参考图</div>') +
      '  </div>' +

      '  <div class="level1-block">' +
      '    <div class="level1-title">练习时长（分钟）</div>' +
      '    <input type="number" id="duration" class="form-input" min="1" value="10">' +
      '  </div>' +

      '  <div class="level1-block">' +
      '    <div class="level1-title">动作照片/视频（可选）</div>' +
      '    <div class="upload-tip">可上传相册或直接拍摄，让老师看到你的动作</div>' +
      '    <input type="file" id="checkin-media" accept="image/*,video/*" capture="environment" onchange="App.views._onCheckinMedia(this)">' +
      (pendingMedia ?
        '    <img class="ref-img" src="' + pendingMedia + '">' : '') +
      '  </div>' +

      '  <button class="primary-btn" onclick="App.views._submitCheckin(\'' + planId + '\', \'' + actionId + '\')">提交打卡</button>' +
      '  <button class="secondary-btn" style="margin-top:8px" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回</button>' +
      '</main>';
  }

  // —— 条件渲染分支 —— //

  // 今日无需打卡页面（未强制打卡时）
  if (isSkip && !alreadyChecked && !forceCheckin) {
    renderSkipPage();
    return;
  }

  // 已打卡提示
  if (alreadyChecked) {
    appEl.innerHTML =
      '<header class="page-header">' +
      '  <button class="back-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回</button>' +
      '  <h1>动作打卡</h1>' +
      '  <span style="width:40px"></span>' +
      '</header>' +
      '<main class="page-body">' +
      '  <div class="empty-tip" style="padding:40px 0">该动作今天已打卡 ✓</div>' +
      '  <button class="primary-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">继续打卡</button>' +
      '  <button class="secondary-btn" style="margin-top:8px" onclick="App.router.go(\'studentHome\')">返回</button>' +
      '</main>';
    return;
  }

  render();
};
