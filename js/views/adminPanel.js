// 管理员面板
App.views = App.views || {};

App.views.adminPanel = function () {
  var appEl = document.getElementById('app');
  appEl.innerHTML =
    '<div class="page-header">' +
    '  <h1>账号管理</h1>' +
    '</div>' +
    '<div class="level1-block">' +
    '  <div id="admin-user-list">加载中...</div>' +
    '</div>';

  loadUsers();
};

async function loadUsers() {
  var listEl = document.getElementById('admin-user-list');
  if (!listEl) return;
  try {
    var users = await App.storage.adminListUsers();
    if (!users || users.length === 0) {
      listEl.innerHTML = '<p style="color:#999;text-align:center;padding:20px">暂无用户</p>';
      return;
    }

    var html = '<table class="admin-table">' +
      '<thead><tr>' +
      '<th>用户名</th><th>昵称</th><th>角色</th><th>状态</th><th>创建时间</th><th>操作</th>' +
      '</tr></thead><tbody>';

    for (var i = 0; i < users.length; i++) {
      var u = users[i];
      var roleLabel = { admin: '管理员', teacher: '老师', student: '学员' }[u.role] || u.role;
      var disabledLabel = u.disabled ? '<span style="color:red">已禁用</span>' : '<span style="color:green">正常</span>';
      var createTime = new Date(u.created_at).toLocaleString('zh-CN');

      var actions = '';
      if (u.role !== 'admin') {
        actions += '<button class="admin-action" data-act="reset" data-id="' + u.id + '">重置密码</button> ';
        actions += '<button class="admin-action" data-act="toggle" data-id="' + u.id + '">' + (u.disabled ? '启用' : '禁用') + '</button> ';
        actions += '<button class="admin-action admin-danger" data-act="delete" data-id="' + u.id + '">删除</button>';
      } else {
        actions = '<span style="color:#999">-</span>';
      }

      html += '<tr>' +
        '<td>' + escapeHtml(u.username) + '</td>' +
        '<td>' + escapeHtml(u.nickname || '') + '</td>' +
        '<td>' + roleLabel + '</td>' +
        '<td>' + disabledLabel + '</td>' +
        '<td>' + createTime + '</td>' +
        '<td>' + actions + '</td>' +
        '</tr>';
    }
    html += '</tbody></table>';
    listEl.innerHTML = html;

    // 绑定操作按钮
    var btns = listEl.querySelectorAll('.admin-action');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', onAdminAction);
    }
  } catch (e) {
    listEl.innerHTML = '<p style="color:red">加载失败：' + escapeHtml(e.message) + '</p>';
  }
}

async function onAdminAction(e) {
  var btn = e.target;
  var act = btn.getAttribute('data-act');
  var id = btn.getAttribute('data-id');
  btn.disabled = true;

  try {
    if (act === 'reset') {
      if (!confirm('确认将该用户密码重置为 123456？')) return;
      await App.storage.adminResetPassword(id);
      App.state.setToast('密码已重置');
    } else if (act === 'toggle') {
      await App.storage.adminToggleDisable(id);
    } else if (act === 'delete') {
      if (!confirm('确认删除该用户？所有关联数据将一并删除，不可恢复！')) return;
      await App.storage.adminDeleteUser(id);
      App.state.setToast('用户已删除');
    }
    loadUsers(); // 刷新列表
  } catch (err) {
    alert('操作失败：' + err.message);
    btn.disabled = false;
  }
}
