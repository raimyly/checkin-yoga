// 应用入口
App.app = (function () {
  var appEl;

  function render() {
    appEl = document.getElementById('app');
    var role = App.state.getRole();

    if (!role) {
      renderRolePage();
      return;
    }

    // 已有角色：根据当前路由渲染对应视图
    var view = App.router.getCurrent();
    if (!view) {
      // 默认进入角色主页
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

    // 给当前页面的标题绑定隐藏切换入口
    bindSwitchOnHome();
  }

  // 角色选择页
  function renderRolePage() {
    appEl.innerHTML =
      '<div class="role-page">' +
      '  <h1 id="role-title">运动打卡</h1>' +
      '  <p class="sub">请选择你的角色</p>' +
      '  <div class="role-btns">' +
      '    <button class="role-btn" data-role="student">我是学员</button>' +
      '    <button class="role-btn" data-role="teacher">我是老师</button>' +
      '  </div>' +
      '  <p class="role-tip">角色选定后不可自行更改</p>' +
      '</div>';

    var btns = appEl.querySelectorAll('.role-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        App.state.setRole(this.getAttribute('data-role'));
        render();
      });
    }

    // 隐藏入口：长按标题3秒 → 切换角色（仅测试用，需已有角色）
    var title = document.getElementById('role-title');
    if (title) bindLongPressSwitch(title);
  }

  // 隐藏入口：连续点击标题5次切换角色（仅测试用，避免手机长按菜单冲突）
  function bindLongPressSwitch(el) {
    var clickCount = 0;
    var resetTimer = null;
    el.addEventListener('click', function () {
      clickCount++;
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(function () { clickCount = 0; }, 1500);

      if (clickCount >= 5) {
        clickCount = 0;
        var current = App.state.getRole();
        if (!current) return;
        var target = current === 'student' ? 'teacher' : 'student';
        App.state.setRole(target);
        App.router.current = target === 'student' ? 'studentHome' : 'teacherHome';
        App.router.params = {};
        render();
        // 用 toast 提示
        App.state.setToast('已切换到' + (target === 'student' ? '学员' : '老师'));
        render();
      }
    });
  }

  // 给主页标题也绑定（已有角色时）
  function bindSwitchOnHome() {
    var titles = document.querySelectorAll('.page-header h1');
    for (var i = 0; i < titles.length; i++) {
      bindLongPressSwitch(titles[i]);
    }
  }

  return { render: render };
})();

// 启动
App.app.render();
