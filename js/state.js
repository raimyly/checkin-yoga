// 全局状态管理 V2 — 登录态 + 工具函数
var App = window.App || {};

App.state = {
  // 获取当前角色（从登录用户信息取，未登录返回 null）
  getRole: function () {
    var u = App.storage.getCurrentUserInfo();
    return u ? u.role : null;
  },

  // 一次性提示（显示后自动清除）
  getToast: function () {
    var t = sessionStorage.getItem('toast');
    if (t) sessionStorage.removeItem('toast');
    return t;
  },
  setToast: function (msg) {
    sessionStorage.setItem('toast', msg);
  },

  // 老师点评已读时间戳：localStorage 持久化 + 按用户区分
  // 这样查看过之后即使退出重新登录，也不会重复提醒
  _lastSeenKey: function () {
    var u = App.storage.getCurrentUserInfo();
    return 'studentLastSeenCommentTs_' + (u && u.id ? u.id : 'guest');
  },
  getLastSeenCommentTs: function () {
    return parseInt(localStorage.getItem(this._lastSeenKey()) || '0', 10);
  },
  setLastSeenCommentTs: function (ts) {
    localStorage.setItem(this._lastSeenKey(), String(ts));
  },

  // 数据库仍存分钟（可为小数），展示时精确到秒
  formatDuration: function (durationMinutes) {
    var totalSeconds = Math.max(0, Math.round((Number(durationMinutes) || 0) * 60));
    var minutes = Math.floor(totalSeconds / 60);
    var seconds = totalSeconds % 60;
    if (minutes === 0) return seconds + '秒';
    return minutes + '分' + (seconds > 0 ? seconds + '秒' : '');
  }
};

// 全局工具：HTML 转义，防止点评内容注入
function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 全局工具：从 DataURL 判断媒体类型（'image' | 'video' | ''）
function getMediaType(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.indexOf('data:image/') === 0) return 'image';
  if (dataUrl.indexOf('data:video/') === 0) return 'video';
  // 兜底：按扩展名
  var lower = dataUrl.toLowerCase();
  if (/\.(png|jpg|jpeg|gif|webp|bmp)(\?|$)/.test(lower)) return 'image';
  if (/\.(mp4|webm|mov|avi|mkv|m4v)(\?|$)/.test(lower)) return 'video';
  return '';
}

// 全局媒体查看器：点击缩略图放大/播放
// mediaType: 'image' | 'video'
function openMediaViewer(dataUrl, mediaType) {
  // 移除已有查看器
  closeMediaViewer();
  var overlay = document.createElement('div');
  overlay.className = 'media-viewer';
  overlay.id = 'media-viewer-overlay';
  var inner = '';
  if (mediaType === 'video') {
    inner = '<video src="' + dataUrl + '" controls autoplay playsinline></video>';
  } else {
    inner = '<img id="media-viewer-img" src="' + dataUrl + '" draggable="false">';
  }
  overlay.innerHTML =
    '<button class="media-close-btn" onclick="closeMediaViewer()">✕</button>' +
    '<div class="media-hint">滚轮缩放 · 双击复位 · 拖动移动</div>' +
    inner;
  // 点击遮罩空白处关闭
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) closeMediaViewer();
  });
  document.body.appendChild(overlay);
  // 阻止背景滚动
  document.body.style.overflow = 'hidden';

  // 图片：滚轮缩放 + 拖动 + 双击复位
  var img = document.getElementById('media-viewer-img');
  if (img) {
    var scale = 1, tx = 0, ty = 0;
    var minScale = 0.5, maxScale = 8;

    function applyTransform() {
      img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
    }

    // 滚轮缩放（以鼠标位置为中心）
    overlay.addEventListener('wheel', function (e) {
      e.preventDefault();
      var delta = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      var newScale = Math.max(minScale, Math.min(maxScale, scale * delta));
      if (newScale === scale) return;
      // 以鼠标为缩放中心：调整 translate
      var rect = overlay.getBoundingClientRect();
      var cx = e.clientX - rect.left - rect.width / 2;
      var cy = e.clientY - rect.top - rect.height / 2;
      tx = cx - (cx - tx) * (newScale / scale);
      ty = cy - (cy - ty) * (newScale / scale);
      scale = newScale;
      applyTransform();
    }, { passive: false });

    // 双击复位
    img.addEventListener('dblclick', function (e) {
      e.stopPropagation();
      scale = 1; tx = 0; ty = 0;
      applyTransform();
    });

    // 拖动移动
    var dragging = false, sx = 0, sy = 0, startTx = 0, startTy = 0;
    img.addEventListener('mousedown', function (e) {
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      startTx = tx; startTy = ty;
      e.preventDefault();
    });
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    function onMove(e) {
      if (!dragging) return;
      tx = startTx + (e.clientX - sx);
      ty = startTy + (e.clientY - sy);
      applyTransform();
    }
    function onUp() { dragging = false; }

    // 触摸：单指拖动 + 双指缩放
    var touchStartDist = 0, touchStartScale = 1;
    var touchStartTx = 0, touchStartTy = 0, touchSx = 0, touchSy = 0;
    img.addEventListener('touchstart', function (e) {
      if (e.touches.length === 1) {
        touchSx = e.touches[0].clientX;
        touchSy = e.touches[0].clientY;
        touchStartTx = tx; touchStartTy = ty;
      } else if (e.touches.length === 2) {
        touchStartDist = _touchDist(e.touches);
        touchStartScale = scale;
      }
    }, { passive: true });
    img.addEventListener('touchmove', function (e) {
      if (e.touches.length === 1) {
        tx = touchStartTx + (e.touches[0].clientX - touchSx);
        ty = touchStartTy + (e.touches[0].clientY - touchSy);
        applyTransform();
        e.preventDefault();
      } else if (e.touches.length === 2) {
        var d = _touchDist(e.touches);
        if (touchStartDist > 0) {
          scale = Math.max(minScale, Math.min(maxScale, touchStartScale * (d / touchStartDist)));
          applyTransform();
        }
        e.preventDefault();
      }
    }, { passive: false });

    // 记录清理函数
    overlay._cleanup = function () {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }
}

function _touchDist(touches) {
  var dx = touches[0].clientX - touches[1].clientX;
  var dy = touches[0].clientY - touches[1].clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

function closeMediaViewer() {
  var overlay = document.getElementById('media-viewer-overlay');
  if (overlay) {
    // 暂停视频释放资源
    var v = overlay.querySelector('video');
    if (v) { try { v.pause(); v.src = ''; } catch (e) {} }
    // 清理图片事件监听
    if (typeof overlay._cleanup === 'function') overlay._cleanup();
    overlay.remove();
  }
  document.body.style.overflow = '';
}
