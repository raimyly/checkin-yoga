// 学员查看老师点评列表：按日期倒序展示该学员收到的全部点评
App.views = App.views || {};

App.views.studentComments = function () {
  var appEl = document.getElementById('app');
  var user = App.storage.getCurrentUser();
  var comments = App.storage.getCommentsByUser(user);

  var mainHtml = '';
  if (comments.length === 0) {
    mainHtml = '<div class="empty-tip" style="padding:40px 0">还没有收到老师的点评</div>';
  } else {
    // 按日期分组：日期 → 计划系列 → 评论
    var dateGroups = {}, dateOrder = [];
    for (var i = 0; i < comments.length; i++) {
      var cm = comments[i];
      var dkey = cm.date;
      if (!dateGroups[dkey]) { dateGroups[dkey] = {}; dateOrder.push(dkey); }
      var pkey = cm.planId || (cm.planName ? decodeURIComponent(cm.planName) : '');
      if (!dateGroups[dkey][pkey]) { dateGroups[dkey][pkey] = { planName: cm.planName ? decodeURIComponent(cm.planName) : '', items: [] }; }
      dateGroups[dkey][pkey].items.push(cm);
    }

    for (var di = 0; di < dateOrder.length; di++) {
      var ds = dateOrder[di];
      var planKeys = Object.keys(dateGroups[ds]);
      var dhtml = '<div class="level1-block"><div class="level1-title">📅 ' + ds + '</div>';
      for (var pk = 0; pk < planKeys.length; pk++) {
        var grp = dateGroups[ds][planKeys[pk]];
        dhtml += '<div class="level2-block"><div class="level2-title">' + grp.planName + '</div>';
        for (var m = 0; m < grp.items.length; m++) {
          var mc = grp.items[m];
          dhtml += '<div class="comment-row">' +
            '<span class="comment-avatar">师</span>' +
            '<div class="comment-bubble">' + (mc.content === '👍' ? '👍' : escapeHtml(mc.content)) + '</div>' +
            '</div>';
        }
        dhtml += '</div>';
      }
      dhtml += '</div>';
      mainHtml += dhtml;
    }
  }

  appEl.innerHTML =
    '<header class="page-header">' +
    '  <button class="back-btn" onclick="App.router.go(\'studentHome\')">返回</button>' +
    '  <h1>老师点评</h1>' +
    '  <span style="width:40px"></span>' +
    '</header>' +
    '<main class="page-body">' +
    mainHtml +
    '</main>';

  // 查看后标记已读
  var maxTs = 0;
  for (var t = 0; t < comments.length; t++) {
    if (comments[t].createdAt > maxTs) maxTs = comments[t].createdAt;
  }
  sessionStorage.setItem('studentLastSeenCommentTs', String(maxTs));
};
