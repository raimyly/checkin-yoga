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
  var editMode = false;  // 编辑已有打卡
  var editingCheckin = null;
  var pendingMedia = null;

  // 查找今天已打卡的记录
  function findTodayCheckin() {
    var all = App.storage.getAllCheckins();
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c.planId === planId && c.actionId === actionId && c.date === todayStr) return c;
    }
    return null;
  }

  if (alreadyChecked) editingCheckin = findTodayCheckin();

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

  // 进入编辑模式
  App.views._enterEditCheckin = function () {
    if (editingCheckin) {
      pendingMedia = editingCheckin.mediaDataUrl || editingCheckin.mediaUrl || null;
    }
    editMode = true;
    render();
  };

  // 保存对打卡的修改
  App.views._saveCheckinEdit = async function () {
    var durEl = document.getElementById('duration');
    var duration = parseInt(durEl.value, 10);
    if (!duration || duration < 1) {
      alert('请填写正确的练习时长');
      return;
    }
    try {
      await App.storage.updateCheckin(editingCheckin.id, {
        durationMinutes: duration,
        mediaUrl: pendingMedia
      });
    } catch (e) {
      alert('修改失败：' + e.message);
      return;
    }
    App.state.setToast('已修改');
    App.router.go('todayCheckin', { planId: planId });
  };

  // 删除打卡
  App.views._deleteCheckin = async function () {
    if (!confirm('确定删除这条打卡记录？')) return;
    try {
      await App.storage.deleteCheckin(editingCheckin.id);
    } catch (e) {
      alert('删除失败：' + e.message);
      return;
    }
    App.state.setToast('已删除');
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
    var isEditing = editMode && editingCheckin;
    var existingDuration = isEditing ? editingCheckin.durationMinutes : 10;
    var titleText = isEditing ? '修改打卡' : '动作打卡';
    var submitBtnText = isEditing ? '保存修改' : '提交打卡';
    var submitAction = isEditing
      ? "App.views._saveCheckinEdit()"
      : "App.views._submitCheckin('" + planId + "', '" + actionId + "')";

    appEl.innerHTML =
      '<header class="page-header">' +
      '  <button class="back-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回</button>' +
      '  <h1>' + titleText + '</h1>' +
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
      '    <input type="number" id="duration" class="form-input" min="1" value="' + existingDuration + '">' +
      '  </div>' +

      '  <div class="level1-block">' +
      '    <div class="level1-title">动作照片/视频（可选）</div>' +
      '    <div class="upload-tip">可上传相册或直接拍摄，让老师看到你的动作</div>' +
      '    <input type="file" id="checkin-media" accept="image/*,video/*" capture="environment" onchange="App.views._onCheckinMedia(this)">' +
      (pendingMedia ?
        '    <img class="ref-img" src="' + pendingMedia + '">' : '') +
      '  </div>' +

      '  <button class="primary-btn" onclick="' + submitAction + '">' + submitBtnText + '</button>' +
      (isEditing ?
        '  <button class="secondary-btn" style="margin-top:8px;color:#e74c3c" onclick="App.views._deleteCheckin()">删除打卡</button>' : '') +
      '  <button class="secondary-btn" style="margin-top:8px" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回</button>' +
      '</main>';
  }

  // —— 条件渲染分支 —— //

  // 今日无需打卡页面（未强制打卡时）
  if (isSkip && !alreadyChecked && !forceCheckin) {
    renderSkipPage();
    return;
  }

  // 已打卡提示（显示详情 + 修改/删除入口）
  if (alreadyChecked && !editMode) {
    var ec = editingCheckin || {};
    var mediaHtml = ec.mediaDataUrl || ec.mediaUrl
      ? '<img class="ref-img" src="' + (ec.mediaDataUrl || ec.mediaUrl) + '">'
      : '<div class="empty-tip" style="padding:10px 0">（当时未上传照片/视频）</div>';
    appEl.innerHTML =
      '<header class="page-header">' +
      '  <button class="back-btn" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回</button>' +
      '  <h1>动作打卡</h1>' +
      '  <span style="width:40px"></span>' +
      '</header>' +
      '<main class="page-body">' +
      '  <div class="level1-block">' +
      '    <div class="level1-title">✅ 今日已打卡</div>' +
      '    <div class="ref-desc">' + (action.desc || '（无描述）') + '</div>' +
      '    <div class="ref-freq">练习 ' + (ec.durationMinutes || 0) + ' 分钟 · ' + todayStr + '</div>' +
      mediaHtml +
      '  </div>' +
      '  <div class="btn-group">' +
      '    <button class="secondary-btn" onclick="App.views._enterEditCheckin()">✏️ 修改</button>' +
      '    <button class="secondary-btn" style="color:#e74c3c" onclick="App.views._deleteCheckin()">🗑 删除</button>' +
      '  </div>' +
      '  <button class="primary-btn" style="margin-top:8px" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">继续打卡</button>' +
      '</main>';
    return;
  }

  render();
};
