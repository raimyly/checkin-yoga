// 应用入口 V2 — 登录态路由
App.app = (function () {
  var appEl;

  // 启动
  async function boot() {
    appEl = document.getElementById('app');

    // 检查登录态
    if (App.storage.isLoggedIn()) {
      // 已登录，尝试初始化缓存
      await App.storage.initCache().catch(function() {});
      render();
    } else {
      // 未登录，先尝试从 localStorage 清除残留（防止 token 失效后缓存脏数据）
      renderLogin();
    }
  }

  function render() {
    // 清理底部 nav（teacher/admin 页不显示）
    document.body.classList.remove('has-bottom-nav');
    var oldNav = document.querySelector('.bottom-nav');
    if (oldNav) oldNav.remove();

    appEl = document.getElementById('app');
    var role = App.state.getRole();

    if (!role) {
      renderLogin();
      return;
    }

    // 管理员 → 管理员面板
    if (role === 'admin') {
      var view = App.router.getCurrent();
      if (!view || view === 'login') {
        view = 'adminPanel';
        App.router.current = view;
      }
      if (view === 'adminPanel') {
        App.views.adminPanel();
      } else {
        view = 'adminPanel';
        App.router.current = view;
        App.views.adminPanel();
      }
      bindHeaderCommon();
      return;
    }

    // 已有角色：根据当前路由渲染对应视图
    var view = App.router.getCurrent();
    if (!view) {
      view = role === 'student' ? 'studentHome' : 'teacherHome';
      App.router.current = view;
    }

    if (view === 'studentHome' && role === 'student') {
      App.views.studentHome();
      injectStudentBottomNav('home');
    } else if (view === 'teacherHome' && role === 'teacher') {
      App.views.teacherHome();
    } else if (view === 'createPlan' && role === 'student') {
      App.views.createPlan();
    } else if (view === 'todayCheckin' && role === 'student') {
      App.views.todayCheckin();
      injectStudentBottomNav('checkin');
    } else if (view === 'actionCheckin' && role === 'student') {
      App.views.actionCheckin(App.router.getParams());
    } else if (view === 'studentComments' && role === 'student') {
      App.views.studentComments();
      injectStudentBottomNav('comments');
    } else if (view === 'studentProfile' && role === 'student') {
      App.views.studentProfile();
      injectStudentBottomNav('me');
    } else if (view === 'archivePlans' && role === 'student') {
      App.views.archivePlans();
      injectStudentBottomNav('me');
    } else if (view === 'teacherReview' && role === 'teacher') {
      App.views.teacherReview(App.router.getParams());
    } else {
      // 视图与角色不匹配，回主页
      App.router.current = role === 'student' ? 'studentHome' : 'teacherHome';
      render();
    }

    bindHeaderCommon();
  }

  // 登录页
  function renderLogin() {
    // 清理底部 nav
    document.body.classList.remove('has-bottom-nav');
    var oldNav = document.querySelector('.bottom-nav');
    if (oldNav) oldNav.remove();

    appEl.innerHTML =
      '<div class="role-page">' +
      '  <h1 class="brand-title">运动打卡</h1>' +
      '  <p class="sub">每天一点点，遇见更好的自己</p>' +
      '  <div class="auth-form">' +
      '    <input id="login-username" type="text" placeholder="用户名" autocomplete="username">' +
      '    <input id="login-password" type="password" placeholder="密码" autocomplete="current-password">' +
      '    <button id="login-btn" class="role-btn">登录</button>' +
      '    <p class="auth-hint" id="login-error"></p>' +
      '    <p class="role-tip">还没有账号？<a id="to-register">去注册</a></p>' +
      '  </div>' +
      '</div>';

    var errorEl = document.getElementById('login-error');
    document.getElementById('to-register').addEventListener('click', renderRegister);

    document.getElementById('login-btn').addEventListener('click', async function () {
      var username = document.getElementById('login-username').value.trim();
      var password = document.getElementById('login-password').value;
      errorEl.textContent = '';
      if (!username || !password) {
        errorEl.textContent = '请填写用户名和密码';
        return;
      }
      this.disabled = true;
      this.textContent = '登录中...';
      try {
        var user = await App.storage.login(username, password);
        // 登录成功，渲染主界面
        render();
      } catch (e) {
        errorEl.textContent = e.message || '登录失败';
        this.disabled = false;
        this.textContent = '登录';
      }
    });

    // 回车登录
    var inputs = document.querySelectorAll('#login-username, #login-password');
    for (var i = 0; i < inputs.length; i++) {
      inputs[i].addEventListener('keydown', function (e) {
        if (e.key === 'Enter') document.getElementById('login-btn').click();
      });
    }
  }

  // 注册页
  function renderRegister() {
    appEl.innerHTML =
      '<div class="role-page">' +
      '  <h1>注册账号</h1>' +
      '  <p class="sub">填写你的信息开始使用</p>' +
      '  <div class="auth-form">' +
      '    <input id="reg-username" type="text" placeholder="用户名（登录用）" maxlength="20">' +
      '    <input id="reg-nickname" type="text" placeholder="昵称（显示用）" maxlength="20">' +
      '    <input id="reg-password" type="password" placeholder="密码（至少6位）" autocomplete="new-password">' +
      '    <div class="role-select">' +
      '      <label><input type="radio" name="reg-role" value="student" checked> 我是学员</label>' +
      '      <label><input type="radio" name="reg-role" value="teacher"> 我是老师</label>' +
      '    </div>' +
      '    <button id="reg-btn" class="role-btn">注册并登录</button>' +
      '    <p class="auth-hint" id="reg-error"></p>' +
      '    <p class="role-tip"><a id="to-login">已有账号，去登录</a></p>' +
      '  </div>' +
      '</div>';

    var errorEl = document.getElementById('reg-error');
    document.getElementById('to-login').addEventListener('click', renderLogin);

    document.getElementById('reg-btn').addEventListener('click', async function () {
      var username = document.getElementById('reg-username').value.trim();
      var nickname = document.getElementById('reg-nickname').value.trim();
      var password = document.getElementById('reg-password').value;
      var roleEl = document.querySelector('input[name="reg-role"]:checked');
      var role = roleEl ? roleEl.value : 'student';
      errorEl.textContent = '';

      if (!username || username.length < 2) { errorEl.textContent = '用户名至少 2 位'; return; }
      if (!nickname) { errorEl.textContent = '请填写昵称'; return; }
      if (!password || password.length < 6) { errorEl.textContent = '密码至少 6 位'; return; }

      this.disabled = true;
      this.textContent = '注册中...';
      try {
        var user = await App.storage.register(username, password, nickname, role);
        render();
      } catch (e) {
        errorEl.textContent = e.message || '注册失败';
        this.disabled = false;
        this.textContent = '注册并登录';
      }
    });
  }

  // 注入底部导航栏（仅学员一级入口页）
  function injectStudentBottomNav(currentTab) {
    // 二级页（actionCheckin/createPlan）不传 currentTab，不注入
    if (!currentTab) return;

    // 清理旧的 nav
    var old = document.querySelector('.bottom-nav');
    if (old) old.remove();

    // body 加 padding-bottom 避免 fixed nav 遮挡内容
    document.body.classList.add('has-bottom-nav');

    // active tab 高亮
    function cls(tab) { return tab === currentTab ? 'nav-active' : ''; }

    var nav = document.createElement('nav');
    nav.className = 'bottom-nav';
    nav.innerHTML =
      '<button class="bottom-nav-item ' + cls('home') + '" onclick="App.router.go(\'studentHome\')">' +
      '  <span class="bottom-nav-icon">🏠</span><span>首页</span>' +
      '</button>' +
      '<button class="bottom-nav-item ' + cls('checkin') + '" onclick="App.router.go(\'todayCheckin\')">' +
      '  <span class="bottom-nav-icon">📋</span><span>今日打卡</span>' +
      '</button>' +
      '<button class="bottom-nav-item ' + cls('comments') + '" onclick="App.router.go(\'studentComments\')">' +
      '  <span class="bottom-nav-icon">💬</span><span>老师点评</span>' +
      '</button>' +
      '<button class="bottom-nav-item ' + cls('me') + '" onclick="App.router.go(\'studentProfile\')">' +
      '  <span class="bottom-nav-icon">👤</span><span>我的</span>' +
      '</button>';
    document.body.appendChild(nav);
  }

  // 公共头部绑定：登出按钮、角色显示、修改密码
  function bindHeaderCommon() {
    // 检查页面是否已有 header（views 层自己渲染的）
    var header = document.querySelector('.page-header, .app-header');
    if (!header) return;
    // 避免重复绑定
    if (header.dataset.authBound) return;
    header.dataset.authBound = '1';

    var user = App.storage.getCurrentUserInfo();
    if (!user) return;

    // 在 header 右侧追加用户信息、登出（改密已移到"我的"页面）
    var right = document.createElement('div');
    right.style.cssText = 'position:absolute;right:12px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:8px;';
    var roleLabel = { admin: '管理员', teacher: '老师', student: '学员' }[user.role] || user.role;
    right.innerHTML =
      '<span style="font-size:12px;color:#666">' + roleLabel + '：' + escapeHtml(user.nickname || user.username) + '</span>' +
      '<button id="logout-btn" style="font-size:12px;padding:4px 10px;border:1px solid #ddd;border-radius:14px;background:#fff;cursor:pointer">退出</button>';
    header.style.position = 'relative';
    header.appendChild(right);

    document.getElementById('logout-btn').addEventListener('click', async function () {
      try { await App.storage.logout(); } catch (e) {}
      App.router.current = null;
      renderLogin();
    });
  }

  // 修改密码弹窗
  function openChangePasswordModal() {
    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML =
      '<div class="modal-box">' +
      '  <h3>修改密码</h3>' +
      '  <input id="pwd-old" type="password" placeholder="原密码" autocomplete="current-password">' +
      '  <input id="pwd-new" type="password" placeholder="新密码（至少6位）" autocomplete="new-password">' +
      '  <input id="pwd-confirm" type="password" placeholder="再输一次新密码" autocomplete="new-password">' +
      '  <div class="modal-error" id="pwd-error"></div>' +
      '  <div class="modal-success" id="pwd-success"></div>' +
      '  <div class="modal-btns">' +
      '    <button class="modal-cancel" id="pwd-cancel">取消</button>' +
      '    <button class="modal-confirm" id="pwd-confirm-btn">确认修改</button>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(overlay);

    function closeModal() {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
    }

    function onKey(e) {
      if (e.key === 'Escape') closeModal();
    }
    document.addEventListener('keydown', onKey);

    // 点击遮罩关闭
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    overlay.querySelector('#pwd-cancel').addEventListener('click', closeModal);

    var errorEl = overlay.querySelector('#pwd-error');
    var successEl = overlay.querySelector('#pwd-success');
    var confirmBtn = overlay.querySelector('#pwd-confirm-btn');

    async function doSubmit() {
      var oldPwd = overlay.querySelector('#pwd-old').value;
      var newPwd = overlay.querySelector('#pwd-new').value;
      var confirmPwd = overlay.querySelector('#pwd-confirm').value;
      errorEl.textContent = '';
      successEl.textContent = '';

      if (!oldPwd) { errorEl.textContent = '请输入原密码'; return; }
      if (!newPwd || newPwd.length < 6) { errorEl.textContent = '新密码至少 6 位'; return; }
      if (newPwd !== confirmPwd) { errorEl.textContent = '两次输入的新密码不一致'; return; }
      if (oldPwd === newPwd) { errorEl.textContent = '新密码不能和原密码相同'; return; }

      confirmBtn.disabled = true;
      confirmBtn.textContent = '修改中...';

      try {
        await App.storage.changePassword(oldPwd, newPwd);
        successEl.textContent = '修改成功！';
        confirmBtn.textContent = '✓ 已完成';
        setTimeout(closeModal, 1200);
      } catch (e) {
        errorEl.textContent = e.message || '修改失败';
        confirmBtn.disabled = false;
        confirmBtn.textContent = '确认修改';
      }
    }

    confirmBtn.addEventListener('click', doSubmit);

    // 回车提交
    var inputs = overlay.querySelectorAll('input');
    for (var i = 0; i < inputs.length; i++) {
      inputs[i].addEventListener('keydown', function (e) {
        if (e.key === 'Enter') doSubmit();
      });
    }

    // 聚焦第一个输入框
    setTimeout(function () { overlay.querySelector('#pwd-old').focus(); }, 50);
  }

  return { boot: boot, render: render, _forceLogin: function() {
    App.router.current = null;
    renderLogin();
  }, _openChangePassword: openChangePasswordModal };
})();

// 启动（等待 storage 先加载）
document.addEventListener('DOMContentLoaded', function () {
  if (App && App.storage) {
    App.app.boot();
  } else {
    // 兜底：延迟启动
    setTimeout(function () { App.app.boot(); }, 200);
  }
});
