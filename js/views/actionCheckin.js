// 单个动作打卡页：手动填写或分段计时 + 可选上传动作照片/视频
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
  var durationMode = 'manual';
  var manualMinutes = null;
  var manualSeconds = null;
  var timerSegments = [];
  var currentSegment = null;
  var timerInterval = null;

  if (typeof App.views._stopCheckinTimer === 'function') {
    App.views._stopCheckinTimer();
  }

  function stopTimerTicker() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }
  App.views._stopCheckinTimer = stopTimerTicker;

  function getCurrentSegmentMs() {
    if (!currentSegment) return 0;
    return currentSegment.elapsedMs + (currentSegment.running ? Date.now() - currentSegment.startedAt : 0);
  }

  function getCompletedTimerMs() {
    return timerSegments.reduce(function (sum, ms) { return sum + ms; }, 0);
  }

  function getTotalTimerMs() {
    return getCompletedTimerMs() + getCurrentSegmentMs();
  }

  function formatTimer(ms) {
    var totalSeconds = Math.floor(ms / 1000);
    var hours = Math.floor(totalSeconds / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    return [hours, minutes, seconds].map(function (n) {
      return String(n).padStart(2, '0');
    }).join(':');
  }

  function timerMinutesText(totalMs) {
    var totalSeconds = Math.floor(totalMs / 1000);
    if (totalSeconds <= 0) return '完成一段计时后即可提交';
    return '提交打卡时长：' + App.state.formatDuration(totalSeconds / 60);
  }

  function updateTimerDisplays() {
    var totalEl = document.getElementById('timer-total');
    if (!totalEl) {
      stopTimerTicker();
      return;
    }
    var currentEl = document.getElementById('timer-current');
    var minutesEl = document.getElementById('timer-submit-minutes');
    var totalMs = getTotalTimerMs();
    if (currentEl) currentEl.textContent = formatTimer(getCurrentSegmentMs());
    totalEl.textContent = formatTimer(totalMs);
    if (minutesEl) minutesEl.textContent = timerMinutesText(totalMs);
  }

  function startTimerTicker() {
    stopTimerTicker();
    updateTimerDisplays();
    if (currentSegment && currentSegment.running) {
      timerInterval = setInterval(updateTimerDisplays, 250);
    }
  }

  function syncManualDuration() {
    var minutesEl = document.getElementById('duration-minutes');
    var secondsEl = document.getElementById('duration-seconds');
    if (minutesEl) manualMinutes = minutesEl.value;
    if (secondsEl) manualSeconds = secondsEl.value;
  }

  function getDurationMinutes() {
    if (durationMode === 'timer') {
      if (currentSegment) {
        alert('请先结束当前分段，再提交打卡');
        return null;
      }
      var totalSeconds = Math.floor(getCompletedTimerMs() / 1000);
      if (totalSeconds < 1) {
        alert('请先完成至少 1 秒计时');
        return null;
      }
      return totalSeconds / 60;
    }

    syncManualDuration();
    var minutes = manualMinutes === '' ? 0 : Number(manualMinutes);
    var seconds = manualSeconds === '' ? 0 : Number(manualSeconds);
    if (!Number.isInteger(minutes) || !Number.isInteger(seconds) || minutes < 0 || seconds < 0 || seconds > 59 || minutes * 60 + seconds < 1) {
      alert('请填写正确的练习时长（分钟和秒）');
      return null;
    }
    return (minutes * 60 + seconds) / 60;
  }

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

  App.views._setDurationMode = function (mode) {
    if (mode !== 'manual' && mode !== 'timer') return;
    if (durationMode === mode) return;
    if (currentSegment) {
      alert('请先结束当前分段，再切换时长填写方式');
      return;
    }
    syncManualDuration();
    durationMode = mode;
    render();
  };

  App.views._startTimerSegment = function () {
    if (currentSegment) return;
    currentSegment = { elapsedMs: 0, startedAt: Date.now(), running: true };
    render();
  };

  App.views._pauseTimerSegment = function () {
    if (!currentSegment || !currentSegment.running) return;
    currentSegment.elapsedMs += Date.now() - currentSegment.startedAt;
    currentSegment.startedAt = null;
    currentSegment.running = false;
    render();
  };

  App.views._resumeTimerSegment = function () {
    if (!currentSegment || currentSegment.running) return;
    currentSegment.startedAt = Date.now();
    currentSegment.running = true;
    render();
  };

  App.views._finishTimerSegment = function () {
    if (!currentSegment) return;
    timerSegments.push(getCurrentSegmentMs());
    currentSegment = null;
    render();
  };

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
    var duration = getDurationMinutes();
    if (duration === null) return;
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
    var duration = getDurationMinutes();
    if (duration === null) return;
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

  function renderTimerPanel() {
    var statusText = '等待开始';
    var statusClass = '';
    if (currentSegment) {
      statusText = currentSegment.running ? '正在计时' : '已暂停';
      statusClass = currentSegment.running ? ' is-running' : ' is-paused';
    } else if (timerSegments.length) {
      statusText = '可以开始下一段';
    }

    var controls = '';
    if (!currentSegment) {
      controls = '<button type="button" class="timer-btn timer-btn-primary" onclick="App.views._startTimerSegment()">' +
        (timerSegments.length ? '开始下一段计时' : '开始计时') + '</button>';
    } else if (currentSegment.running) {
      controls = '<button type="button" class="timer-btn timer-btn-secondary" onclick="App.views._pauseTimerSegment()">暂停</button>' +
        '<button type="button" class="timer-btn timer-btn-finish" onclick="App.views._finishTimerSegment()">结束本段</button>';
    } else {
      controls = '<button type="button" class="timer-btn timer-btn-primary" onclick="App.views._resumeTimerSegment()">继续计时</button>' +
        '<button type="button" class="timer-btn timer-btn-finish" onclick="App.views._finishTimerSegment()">结束本段</button>';
    }

    var segmentListHtml = '';
    if (timerSegments.length) {
      segmentListHtml = '<div class="timer-segment-list"><div class="timer-segment-title">已完成分段</div>';
      for (var i = 0; i < timerSegments.length; i++) {
        segmentListHtml += '<div class="timer-segment-row"><span>第 ' + (i + 1) + ' 段</span>' +
          '<strong>' + formatTimer(timerSegments[i]) + '</strong></div>';
      }
      segmentListHtml += '</div>';
    }

    return '<div class="checkin-timer">' +
      '<div class="timer-head"><span class="timer-status' + statusClass + '">' + statusText + '</span>' +
      '<span class="timer-segment-count">已完成 ' + timerSegments.length + ' 段</span></div>' +
      '<div class="timer-display-label">本段计时</div>' +
      '<div id="timer-current" class="timer-digits">' + formatTimer(getCurrentSegmentMs()) + '</div>' +
      '<div class="timer-controls">' + controls + '</div>' +
      '<div class="timer-summary"><span>累计总时长</span><strong id="timer-total">' + formatTimer(getTotalTimerMs()) + '</strong></div>' +
      '<div id="timer-submit-minutes" class="timer-submit-hint">' + timerMinutesText(getTotalTimerMs()) + '</div>' +
      segmentListHtml +
      '<div class="timer-note">暂停时间不计入总时长，提交时保留实际分钟和秒数。</div>' +
      '</div>';
  }

  function render() {
    stopTimerTicker();
    syncManualDuration();
    var isEditing = editMode && editingCheckin;
    var existingSeconds = isEditing ? Math.round((Number(editingCheckin.durationMinutes) || 0) * 60) : 600;
    if (manualMinutes === null) {
      manualMinutes = String(Math.floor(existingSeconds / 60));
      manualSeconds = String(existingSeconds % 60);
    }
    var titleText = isEditing ? '修改打卡' : '动作打卡';
    var submitBtnText = isEditing ? '保存修改' : '提交打卡';
    var submitAction = isEditing
      ? "App.views._saveCheckinEdit()"
      : "App.views._submitCheckin('" + planId + "', '" + actionId + "')";
    var submitDisabled = durationMode === 'timer' && (currentSegment || getCompletedTimerMs() < 1000);
    var durationBody = durationMode === 'manual'
      ? '<div class="duration-manual-row">' +
        '<label class="duration-field"><input type="number" id="duration-minutes" class="form-input" min="0" step="1" value="' + manualMinutes + '"><span>分钟</span></label>' +
        '<label class="duration-field"><input type="number" id="duration-seconds" class="form-input" min="0" max="59" step="1" value="' + manualSeconds + '"><span>秒</span></label>' +
        '</div>'
      : renderTimerPanel();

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
      '    <div class="level1-title">练习时长</div>' +
      '    <div class="duration-mode-tabs">' +
      '      <button type="button" class="duration-mode-tab' + (durationMode === 'manual' ? ' is-active' : '') + '" onclick="App.views._setDurationMode(\'manual\')">手动填写</button>' +
      '      <button type="button" class="duration-mode-tab' + (durationMode === 'timer' ? ' is-active' : '') + '" onclick="App.views._setDurationMode(\'timer\')">计时打卡</button>' +
      '    </div>' +
      durationBody +
      '  </div>' +

      '  <div class="level1-block">' +
      '    <div class="level1-title">动作照片/视频（可选）</div>' +
      '    <div class="upload-tip">可上传相册或直接拍摄，让老师看到你的动作</div>' +
      '    <input type="file" id="checkin-media" accept="image/*,video/*" capture="environment" onchange="App.views._onCheckinMedia(this)">' +
      (pendingMedia ?
        '    <img class="ref-img" src="' + pendingMedia + '">' : '') +
      '  </div>' +

      '  <button class="primary-btn' + (submitDisabled ? ' is-disabled' : '') + '"' + (submitDisabled ? ' disabled' : '') + ' onclick="' + submitAction + '">' + submitBtnText + '</button>' +
      (isEditing ?
        '  <button class="secondary-btn" style="margin-top:8px;color:#e74c3c" onclick="App.views._deleteCheckin()">删除打卡</button>' : '') +
      '  <button class="secondary-btn" style="margin-top:8px" onclick="App.router.go(\'todayCheckin\', {planId: \'' + planId + '\'})">返回</button>' +
      '</main>';

    if (durationMode === 'timer') startTimerTicker();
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
      '    <div class="ref-freq">练习 ' + App.state.formatDuration(ec.durationMinutes) + ' · ' + todayStr + '</div>' +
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
