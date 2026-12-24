// 老师点评横幅已读状态测试：查看后不再重复提醒，退出重登仍保持
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const stateSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'state.js'), 'utf8');
const homeSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'views', 'studentHome.js'), 'utf8');

// store 模拟 localStorage：跨「会话」保留，等同于退出后重新登录
function createSession(store, comments) {
  const appEl = { innerHTML: '' };
  const App = {
    views: {},
    router: { go() {} },
    schedule: { ymd() { return '2026-12-24'; } },
    storage: {
      getAll() { return []; },
      getCurrentUser() { return '测试学员'; },
      getCurrentUserInfo() { return { id: 'u2', username: 'stu', nickname: '测试学员', role: 'student' }; },
      getCommentsByUser() { return comments; },
      getAllCheckins() { return []; }
    }
  };
  const context = {
    App,
    document: { getElementById(id) { return id === 'app' ? appEl : null; } },
    localStorage: {
      getItem(key) {
        return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
      },
      setItem(key, value) { store[key] = String(value); },
      removeItem(key) { delete store[key]; }
    },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(stateSource, context);
  vm.runInContext(homeSource, context);

  return {
    App,
    render() {
      App.views.studentHome();
      return appEl.innerHTML;
    }
  };
}

test('查看点评后横幅不再出现，退出重新登录也不重复提醒', () => {
  const store = {};
  const comments = [{ createdAt: 500, planName: '核心训练', content: '动作到位' }];

  const first = createSession(store, comments);
  assert.ok(first.render().includes('老师有 1 条新点评'));

  // 学员查看点评页后标记已读
  first.App.state.setLastSeenCommentTs(500);

  // 新会话 = 退出后重新登录
  const second = createSession(store, comments);
  assert.ok(!second.render().includes('新点评'));
  assert.strictEqual(second.App.state.getLastSeenCommentTs(), 500);
});

test('有新点评时仍会提醒', () => {
  const store = { studentLastSeenCommentTs_u2: '500' };
  const comments = [
    { createdAt: 500, planName: '核心训练', content: '动作到位' },
    { createdAt: 800, planName: '核心训练', content: '继续加油' }
  ];

  const session = createSession(store, comments);
  assert.ok(session.render().includes('老师有 1 条新点评'));
});

test('已读时间按用户分别保存', () => {
  const store = {};
  const session = createSession(store, []);
  session.App.state.setLastSeenCommentTs(900);

  assert.strictEqual(store.studentLastSeenCommentTs_u2, '900');
  assert.strictEqual(session.App.state.getLastSeenCommentTs(), 900);
});
