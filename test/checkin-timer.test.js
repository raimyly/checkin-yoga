// 学员打卡分段计时器测试（用 VM 加载原生前端视图，不启动浏览器）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'views', 'actionCheckin.js'), 'utf8');
const stateSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'state.js'), 'utf8');

function createHarness() {
  let nowMs = 0;
  let submitted = null;
  const alerts = [];
  const appEl = { innerHTML: '' };

  class FakeDate extends Date {
    static now() { return nowMs; }
  }

  const App = {
    views: {},
    router: {
      params: { planId: 'p1', actionId: 'a1' },
      getParams() { return this.params; },
      go() {}
    },
    schedule: { ymd() { return '2026-12-24'; } },
    storage: {
      getPlanById() { return { id: 'p1', name: '核心训练' }; },
      getActionById() { return { id: 'a1', desc: '下犬式', frequency: { type: 'daily' } }; },
      isActionCheckedToday() { return false; },
      getAllCheckins() { return []; },
      async addCheckin(data) { submitted = data; return data; }
    }
  };

  const context = {
    App,
    Date: FakeDate,
    document: { getElementById(id) { return id === 'app' ? appEl : null; } },
    alert(message) { alerts.push(message); },
    confirm() { return true; },
    setInterval() { return 1; },
    clearInterval() {},
    sessionStorage: { setItem() {}, getItem() { return null; }, removeItem() {} },
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(stateSource, context);
  vm.runInContext(source, context);
  App.views.actionCheckin({ planId: 'p1', actionId: 'a1' });

  return {
    App,
    appEl,
    alerts,
    setNow(ms) { nowMs = ms; },
    getSubmitted() { return submitted; }
  };
}

test('多段计时累计总时长，暂停时间不计入', async () => {
  const h = createHarness();
  h.App.views._setDurationMode('timer');

  h.setNow(1000);
  h.App.views._startTimerSegment();
  h.setNow(66000);
  h.App.views._pauseTimerSegment();
  h.setNow(76000); // 暂停 10 秒，不应计入
  h.App.views._resumeTimerSegment();
  h.setNow(101000);
  h.App.views._finishTimerSegment(); // 第一段 90 秒

  h.setNow(111000);
  h.App.views._startTimerSegment();
  h.setNow(141000);
  h.App.views._finishTimerSegment(); // 第二段 30 秒，累计 120 秒

  assert.match(h.appEl.innerHTML, /第 1 段/);
  assert.match(h.appEl.innerHTML, /第 2 段/);
  assert.match(h.appEl.innerHTML, /00:02:00/);

  await h.App.views._submitCheckin('p1', 'a1');
  assert.strictEqual(h.getSubmitted().durationMinutes, 2);
});

test('当前分段未结束时不能提交打卡', async () => {
  const h = createHarness();
  h.App.views._setDurationMode('timer');
  h.setNow(1000);
  h.App.views._startTimerSegment();
  h.setNow(31000);

  await h.App.views._submitCheckin('p1', 'a1');

  assert.strictEqual(h.getSubmitted(), null);
  assert.ok(h.alerts.includes('请先结束当前分段，再提交打卡'));
});

test('计时提交保留实际秒数，不再向上取整', async () => {
  const h = createHarness();
  h.App.views._setDurationMode('timer');
  h.setNow(1000);
  h.App.views._startTimerSegment();
  h.setNow(2000);
  h.App.views._finishTimerSegment();

  await h.App.views._submitCheckin('p1', 'a1');
  assert.strictEqual(h.getSubmitted().durationMinutes, 1 / 60);
  assert.strictEqual(h.App.state.formatDuration(h.getSubmitted().durationMinutes), '1秒');
});

test('小数分钟统一格式化为分秒', () => {
  const h = createHarness();
  assert.strictEqual(h.App.state.formatDuration(1.5), '1分30秒');
  assert.strictEqual(h.App.state.formatDuration(10), '10分');
  assert.strictEqual(h.App.state.formatDuration(0.5), '30秒');
});
