// 学员 "我的" 页面
App.views.studentProfile = function () {
  var appEl = document.getElementById('app');
  var user = App.storage.getCurrentUserInfo() || {};
  var nickname = user.nickname || user.username || '';

  appEl.innerHTML =
    '<header class="page-header">' +
    '  <h1>我的</h1>' +
    '  <span class="role-tag">学员</span>' +
    '</header>' +
    '<main class="page-body">' +
    // 头像 + 昵称（大卡）
    '  <div class="profile-card">' +
    '    <div class="profile-avatar" id="profile-avatar">🎯</div>' +
    '    <div class="profile-info">' +
    '      <div class="profile-name" id="profile-name">' + escapeHtml(nickname) + '</div>' +
    '      <div class="profile-sub">@' + escapeHtml(user.username || '') + '</div>' +
    '    </div>' +
    '  </div>' +
    // 设置列表
    '  <div class="profile-list">' +
    '    <button class="profile-row" onclick="App.views._openEditName()">' +
    '      <span class="profile-row-icon">✏️</span>' +
    '      <span class="profile-row-label">修改昵称</span>' +
    '      <span class="profile-row-arrow">›</span>' +
    '    </button>' +
    '    <button class="profile-row" onclick="App.views._openChangePwdFromProfile()">' +
    '      <span class="profile-row-icon">🔒</span>' +
    '      <span class="profile-row-label">修改密码</span>' +
    '      <span class="profile-row-arrow">›</span>' +
    '    </button>' +
    '  </div>' +
    '  <div class="profile-list" style="margin-top:16px">' +
    '    <button class="profile-row" onclick="App.router.go(\'archivePlans\')">' +
    '      <span class="profile-row-icon">📁</span>' +
    '      <span class="profile-row-label">往期计划</span>' +
    '      <span class="profile-row-arrow">›</span>' +
    '    </button>' +
    '  </div>' +
    '  <div class="profile-list" style="margin-top:16px">' +
    '    <button class="profile-row" onclick="App.views._logout()">' +
    '      <span class="profile-row-icon">🚪</span>' +
    '      <span class="profile-row-label" style="color:#e74c3c">退出登录</span>' +
    '      <span class="profile-row-arrow">›</span>' +
    '    </button>' +
    '  </div>' +
    '</main>';
};

// 修改昵称弹窗
App.views._openEditName = function () {
  var user = App.storage.getCurrentUserInfo() || {};
  var current = user.nickname || user.username || '';

  var overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML =
    '<div class="modal-box">' +
    '  <h3>修改昵称</h3>' +
    '  <input id="edit-name-input" type="text" maxlength="20" value="' + escapeAttr(current) + '" placeholder="新昵称">' +
    '  <div class="modal-error" id="edit-name-error"></div>' +
    '  <div class="modal-success" id="edit-name-success"></div>' +
    '  <div class="modal-btns">' +
    '    <button class="modal-cancel" id="edit-name-cancel">取消</button>' +
    '    <button class="modal-confirm" id="edit-name-confirm">确认修改</button>' +
    '  </div>' +
    '</div>';
  document.body.appendChild(overlay);

  function closeModal() {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') closeModal(); }
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', function (e) { if (e.target === overlay) closeModal(); });
  overlay.querySelector('#edit-name-cancel').addEventListener('click', closeModal);

  var errorEl = overlay.querySelector('#edit-name-error');
  var successEl = overlay.querySelector('#edit-name-success');
  var confirmBtn = overlay.querySelector('#edit-name-confirm');
  var input = overlay.querySelector('#edit-name-input');

  async function doSubmit() {
    var newName = input.value.trim();
    errorEl.textContent = '';
    successEl.textContent = '';
    if (!newName) { errorEl.textContent = '昵称不能为空'; return; }
    if (newName === current) { errorEl.textContent = '昵称没有变化'; return; }

    confirmBtn.disabled = true;
    confirmBtn.textContent = '修改中...';
    try {
      await App.storage.updateCurrentUserNickname(newName);
      successEl.textContent = '修改成功！';
      confirmBtn.textContent = '✓ 已完成';
      setTimeout(function () {
        closeModal();
        App.views.studentProfile();
      }, 900);
    } catch (e) {
      errorEl.textContent = e.message || '修改失败';
      confirmBtn.disabled = false;
      confirmBtn.textContent = '确认修改';
    }
  }

  confirmBtn.addEventListener('click', doSubmit);
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSubmit(); });
  setTimeout(function () { input.focus(); input.select(); }, 50);
};

// 从【我的】页跳转到改密弹窗（复用 app.js 的 openChangePasswordModal）
App.views._openChangePwdFromProfile = function () {
  if (App.app._openChangePassword) {
    App.app._openChangePassword();
  } else {
    // 兜底：如果没暴露就调原入口
    var modalBtn = document.getElementById('change-pwd-btn');
    if (modalBtn) modalBtn.click();
  }
};

// 登出
App.views._logout = async function () {
  try { await App.storage.logout(); } catch (e) {}
  App.router.current = null;
  if (window.App && App.app && App.app._forceLogin) {
    App.app._forceLogin();
  } else {
    location.reload();
  }
};

// === 小工具 ===
function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function escapeAttr(s) { return escapeHtml(s); }
