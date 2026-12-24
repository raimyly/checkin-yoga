// 创建打卡内容表单
App.views = App.views || {};

App.views.createPlan = function () {
  var appEl = document.getElementById('app');
  var params = App.router.getParams();
  var editPlanId = params.planId || ''; // 有值=编辑模式
  var editPlan = editPlanId ? App.storage.getPlanById(editPlanId) : null;
  var copyPlan = params.copyFrom ? App.storage.getPlanById(params.copyFrom) : null;
  var sourcePlan = editPlan || copyPlan;

  // 频率类型
  var freqTypes = [
    { value: 'daily', label: '每天' },
    { value: 'weekly_count', label: '每周N次' },
    { value: 'weekly_days', label: '固定周几' },
    { value: 'interval', label: '每隔N天' }
  ];

  // 周期单位
  var periodUnits = [
    { value: 'week', label: '周' },
    { value: 'month', label: '月' },
    { value: 'year', label: '年' },
    { value: 'infinite', label: '无限期' }
  ];

  // 星期选项
  var weekdays = ['一', '二', '三', '四', '五', '六', '日'];

  // 频率摘要文字
  function freqText(f) {
    if (!f) return '';
    if (f.type === 'daily') return '每天';
    if (f.type === 'weekly_count') return '每周' + f.count + '次';
    if (f.type === 'weekly_days') return '每周' + f.days.map(function (d) { return weekdays[d - 1]; }).join('、');
    if (f.type === 'interval') return '每隔' + f.days + '天';
    return '';
  }

  // 临时状态
  var actions = []; // {desc, mediaDataUrl, frequency}
  var pendingActionMedia = null;

  // 编辑或复制模式：深拷贝预填内容，后续修改不影响原计划
  if (sourcePlan && Array.isArray(sourcePlan.actions)) {
    actions = JSON.parse(JSON.stringify(sourcePlan.actions));
  }

  // 读文件
  function readImage(inputEl, cb) {
    var file = inputEl.files && inputEl.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) { cb(e.target.result); };
    reader.readAsDataURL(file);
  }

  // 保存当前表单状态，避免 render 重建时丢失
  var formState = {
    goalName: (sourcePlan && sourcePlan.name) ? sourcePlan.name : '',
    periodNum: (sourcePlan && sourcePlan.period && sourcePlan.period.num) ? String(sourcePlan.period.num) : '1',
    periodUnit: (sourcePlan && sourcePlan.period && sourcePlan.period.unit) ? sourcePlan.period.unit : 'week',
    freqType: 'daily',
    actionDesc: ''
  };

  function captureFormState() {
    var gn = document.getElementById('goal-name');
    if (gn) formState.goalName = gn.value;
    var pn = document.getElementById('period-num');
    if (pn) formState.periodNum = pn.value;
    var pu = document.getElementById('period-unit');
    if (pu) formState.periodUnit = pu.value;
    var fc = document.querySelector('input[name="freq"]:checked');
    if (fc) formState.freqType = fc.value;
    var ad = document.getElementById('action-desc');
    if (ad) formState.actionDesc = ad.value;
  }

  function render() {
    // 重建前先捕获当前输入值
    captureFormState();

    // 添加动作区的频率单选
    var freqRadios = '';
    for (var i = 0; i < freqTypes.length; i++) {
      freqRadios +=
        '<label class="radio-line">' +
        '  <input type="radio" name="freq" value="' + freqTypes[i].value + '" ' +
        (freqTypes[i].value === formState.freqType ? 'checked' : '') + ' onchange="App.views._onFreqChange(this.value)">' +
        '  <span>' + freqTypes[i].label + '</span>' +
        '</label>';
    }

    var unitOptions = '';
    for (var j = 0; j < periodUnits.length; j++) {
      unitOptions += '<option value="' + periodUnits[j].value + '"' +
        (periodUnits[j].value === formState.periodUnit ? ' selected' : '') + '>' +
        periodUnits[j].label + '</option>';
    }

    // 已添加动作列表
    var actionsHtml = '';
    if (actions.length === 0) {
      actionsHtml = '<div class="empty-tip" style="padding:16px 0">暂未添加动作</div>';
    } else {
      for (var k = 0; k < actions.length; k++) {
        actionsHtml +=
          '<div class="action-item">' +
          '  <div class="action-no">动作' + (k + 1) + '</div>' +
          '  <div class="action-main">' +
          '    <div class="action-desc">' + (actions[k].desc || '（无描述）') + '</div>' +
          '    <div class="action-freq">' + freqText(actions[k].frequency) + '</div>' +
          '  </div>' +
          (actions[k].mediaDataUrl ?
            (getMediaType(actions[k].mediaDataUrl) === 'video'
              ? '  <video class="action-thumb" src="' + actions[k].mediaDataUrl + '" controls preload="metadata"></video>'
              : '  <img class="action-thumb" src="' + actions[k].mediaDataUrl + '">') : '') +
          '  <button class="text-btn" onclick="App.views._removeAction(' + k + ')">删除</button>' +
          '</div>';
      }
    }

    appEl.innerHTML =
      '<header class="page-header">' +
      '  <button class="back-btn" onclick="App.router.go(\'studentHome\')">返回</button>' +
      '  <h1>' + (editPlan ? '修改打卡计划' : '创建打卡计划') + '</h1>' +
      '  <span style="width:40px"></span>' +
      '</header>' +
      '<main class="page-body">' +

      '  <div class="level1-block">' +
      '    <div class="level1-title">目标</div>' +
      '    <input type="text" id="goal-name" class="form-input" placeholder="如：锻炼核心" value="' + formState.goalName.replace(/"/g, '&quot;') + '">' +
      '  </div>' +

      '  <div class="level1-block">' +
      '    <div class="level1-title">动作</div>' +
      '    <div class="level2-list">' + actionsHtml + '</div>' +
      '    <div class="add-action-area">' +
      '      <textarea id="action-desc" class="form-input" rows="2" placeholder="请填写下一个要添加的动作">' + formState.actionDesc + '</textarea>' +
      '      <div class="upload-tip">动作参考图/视频（可选）</div>' +
      '      <input type="file" id="action-media" accept="image/*,video/*" capture="environment" onchange="App.views._onActionMediaPick(this)">' +
      '      <div class="freq-block">' +
      '        <div class="upload-tip">该动作的练习频率</div>' +
      freqRadios +
      '        <div id="freq-extra"></div>' +
      '      </div>' +
      '      <button class="primary-btn" style="margin:8px 0 0" onclick="App.views._addAction()">+ 添加动作</button>' +
      '    </div>' +
      '  </div>' +

      '  <div class="level1-block">' +
      '    <div class="level1-title">周期时长（整个系列）</div>' +
      '    <div class="period-row">' +
      '      <input type="number" id="period-num" class="form-input" style="width:80px" min="1" value="' + formState.periodNum + '">' +
      '      <select id="period-unit" class="form-input" style="width:120px" onchange="App.views._onPeriodUnitChange(this.value)">' + unitOptions + '</select>' +
      '    </div>' +
      '  </div>' +

      '<button class="primary-btn" style="margin-top:16px" onclick="App.views._savePlan()">' + (editPlan ? '保存修改' : '创建计划') + '</button>' +
      '</main>';

    App.views._onFreqChange(formState.freqType);
    App.views._onPeriodUnitChange(formState.periodUnit);
  }

  // 频率变化时渲染附加输入（服务于当前要添加的动作）
  App.views._onFreqChange = function (val) {
    var extra = document.getElementById('freq-extra');
    if (!extra) return;
    var html = '';
    if (val === 'weekly_count') {
      html = '<div class="freq-extra-line">每周 <input type="number" id="freq-num" class="mini-input" min="1" max="7" value="3"> 次</div>';
    } else if (val === 'weekly_days') {
      html = '<div class="freq-extra-line">请选择周几（可多选）</div><div class="weekday-row">';
      for (var i = 0; i < weekdays.length; i++) {
        html += '<label class="weekday-chip"><input type="checkbox" name="weekday" value="' + (i + 1) + '">' + weekdays[i] + '</label>';
      }
      html += '</div>';
    } else if (val === 'interval') {
      html = '<div class="freq-extra-line">每隔 <input type="number" id="freq-num" class="mini-input" min="1" value="2"> 天</div>';
    } else {
      html = '<div class="freq-extra-line tip-line">每天都练</div>';
    }
    extra.innerHTML = html;
  };

  // 周期单位变化
  App.views._onPeriodUnitChange = function (val) {
    var numEl = document.getElementById('period-num');
    if (!numEl) return;
    numEl.disabled = (val === 'infinite');
    if (val === 'infinite') numEl.value = '';
  };

  // 动作参考图选择
  App.views._onActionMediaPick = function (inputEl) {
    readImage(inputEl, function (dataUrl) {
      pendingActionMedia = dataUrl;
    });
  };

  // 读取当前添加区的频率
  function readCurrentFreq() {
    var freqChecked = document.querySelector('input[name="freq"]:checked');
    var freqType = freqChecked ? freqChecked.value : 'daily';
    var frequency = { type: freqType };

    if (freqType === 'weekly_count') {
      var n = parseInt(document.getElementById('freq-num').value, 10);
      if (!n || n < 1) { alert('请填写每周次数'); return null; }
      frequency.count = n;
    } else if (freqType === 'weekly_days') {
      var days = [];
      var checks = document.querySelectorAll('input[name="weekday"]:checked');
      for (var i = 0; i < checks.length; i++) {
        days.push(parseInt(checks[i].value, 10));
      }
      if (days.length === 0) { alert('请至少选择一个周几'); return null; }
      frequency.days = days;
    } else if (freqType === 'interval') {
      var d = parseInt(document.getElementById('freq-num').value, 10);
      if (!d || d < 1) { alert('请填写间隔天数'); return null; }
      frequency.days = d;
    }
    return frequency;
  }

  // 添加动作
  App.views._addAction = function () {
    var descEl = document.getElementById('action-desc');
    var desc = descEl ? descEl.value.trim() : '';
    if (!desc && !pendingActionMedia) {
      alert('请填写动作描述或上传图片');
      return;
    }
    var frequency = readCurrentFreq();
    if (!frequency) return; // readCurrentFreq 已 alert

    actions.push({ desc: desc, mediaDataUrl: pendingActionMedia, frequency: frequency });
    pendingActionMedia = null;
    // 先清空 DOM 上的输入框，防止 render 内 captureFormState 读回旧值
    var ad = document.getElementById('action-desc');
    if (ad) ad.value = '';
    formState.actionDesc = '';
    render();
  };

  // 删除动作
  App.views._removeAction = function (idx) {
    actions.splice(idx, 1);
    render();
  };

  // 保存计划
  App.views._savePlan = async function () {
    var name = document.getElementById('goal-name').value.trim();
    if (!name) { alert('请填写目标名称'); return; }
    if (actions.length === 0) { alert('请至少添加一个动作'); return; }

    var periodNum = document.getElementById('period-num').value;
    var periodUnit = document.getElementById('period-unit').value;
    var period = { unit: periodUnit };
    if (periodUnit !== 'infinite') {
      period.num = parseInt(periodNum, 10);
      if (!period.num || period.num < 1) { alert('请填写周期时长数字'); return; }
    }

    try {
      if (editPlanId) {
        // 编辑模式
        await App.storage.updatePlan(editPlanId, function (plan) {
          plan.name = name;
          plan.actions = actions.slice();
          plan.periodCount = period.num || 1;
          plan.periodUnit = period.unit;
        });
        App.state.setToast('计划「' + name + '」已更新');
      } else {
        await App.storage.addPlan({
          name: name,
          actions: actions.slice(),
          periodCount: period.num || 1,
          periodUnit: period.unit,
          recreatedFrom: copyPlan ? copyPlan.id : null
        });
        App.state.setToast('计划「' + name + '」已保存');
      }
    } catch (e) {
      alert('保存失败：' + e.message);
      return;
    }

    // 清临时状态，避免返回该页时残留
    actions = [];
    pendingActionMedia = null;

    App.router.go('studentHome');
  };

  render();
};
