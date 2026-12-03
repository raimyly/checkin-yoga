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
    } else if (view === 'teacherHome' && role === 'teacher') {
      App.views.teacherHome();
    } else if (view === 'createPlan' && role === 'student') {
      App.views.createPlan();
    } else if (view === 'todayCheckin' && role === 'student') {
      App.views.todayCheckin();
    } else if (view === 'actionCheckin' && role === 'student') {
      App.views.actionCheckin(App.router.getParams());
    } else if (view === 'studentComments' && role === 'student') {
      App.views.studentComments();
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
    appEl.innerHTML =
      '<div class="role-page">' +
      '  <h1>运动打卡</h1>' +
      '  <p class="sub">请登录你的账号</p>' +
      '  <div class="auth-form">' +
      '    <input id="login-username" type="text" placeholder="用户名" autocomplete="username">' +
      '    <input id="login-password" type="password" placeholder="密码" autocomplete="current-password">' +
      '    <button id="login-btn" class="role-btn">登录</button>' +
      '    <p class="auth-hint" id="login-error"></p>' +
      '    <p class="role-tip">还没有账号？<a id="to-register">去注册</a></p>' +
      '    <p class="role-tip" style="margin-top:12px;font-size:12px;color:#999">管理员预设：admin / 123456</p>' +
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

  // 公共头部绑定：登出按钮、角色显示
  function bindHeaderCommon() {
    // 检查页面是否已有 header（views 层自己渲染的）
    var header = document.querySelector('.page-header, .app-header');
    if (!header) return;
    // 避免重复绑定
    if (header.dataset.authBound) return;
    header.dataset.authBound = '1';

    var user = App.storage.getCurrentUserInfo();
    if (!user) return;

    // 在 header 右侧追加用户信息和登出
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

  return { boot: boot, render: render };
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
