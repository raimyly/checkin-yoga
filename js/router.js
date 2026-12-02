// 简易路由（基于内存状态，第一版不用 URL hash）
App.router = {
  current: null,
  params: {},

  // 解析 query 字符串： "planId=x&actionId=y" -> {planId:x, actionId:y}
  _parse: function (qs) {
    if (!qs || typeof qs !== 'string') return {};
    var out = {};
    var pairs = qs.split('&');
    for (var i = 0; i < pairs.length; i++) {
      var kv = pairs[i].split('=');
      if (kv.length === 2) {
        out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1]);
      }
    }
    return out;
  },

  // 导航到某视图，可选参数（对象或 query 字符串）
  go: function (viewName, params) {
    this.current = viewName;
    if (params && typeof params === 'object') {
      this.params = params;
    } else if (typeof params === 'string') {
      this.params = this._parse(params);
    } else {
      this.params = {};
    }
    App.app.render();
  },

  getCurrent: function () {
    return this.current;
  },

  getParams: function () {
    return this.params || {};
  }
};
