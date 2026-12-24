// 学员首页当前计划 / 往期计划分组测试
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'views', 'studentHome.js'), 'utf8');
const archiveSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'views', 'archivePlans.js'), 'utf8');

function createHome(plans) {
  const store = {};
  const appEl = { innerHTML: '' };
  const App = {
    views: {},
    router: { go() {} },
    schedule: { ymd() { return '2026-12-24'; } },
    storage: {
      getAll() { return plans; },
      getCurrentUser() { return '测试学员'; },
      getCommentsByUser() { return []; },
      getAllCheckins() { return []; }
    },
    state: { getToast() { return null; }, getLastSeenCommentTs() { return 0; } }
  };
  const context = {
    App,
    document: { getElementById(id) { return id === 'app' ? appEl : null; } },
    sessionStorage: {
      getItem(key) {
        return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
      },
      setItem(key, value) { store[key] = String(value); }
    },
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(source, context);

  return {
    App,
    store,
    context,
    appEl,
    render() {
      App.views.studentHome();
      return appEl.innerHTML;
    }
  };
}

// 「我的-往期计划」页渲染
function renderArchivePlans(plans) {
  const home = createHome(plans);
  vm.runInContext(archiveSource, home.context);
  home.App.views.archivePlans();
  return home.appEl.innerHTML;
}

// 展开状态下的渲染结果（用于验证往期卡片内容）
function renderExpandedPlans(plans) {
  const home = createHome(plans);
  home.store.studentArchiveExpanded = '1';
  return home.render();
}

function makePlan(id, name, status) {
  return { id, name, status, actions: [] };
}

test('已到期计划统一放到往期计划，其他计划留在我的计划', () => {
  const html = renderExpandedPlans([
    makePlan('active', '进行中的计划', 'active'),
    makePlan('expired-a', '过往计划甲', 'expired'),
    makePlan('done', '已完成的计划', 'done'),
    makePlan('expired-b', '过往计划乙', 'expired')
  ]);

  const activeIndex = html.indexOf('进行中的计划');
  const doneIndex = html.indexOf('已完成的计划');
  const archiveIndex = html.indexOf('往期计划');
  const expiredAIndex = html.indexOf('过往计划甲');
  const expiredBIndex = html.indexOf('过往计划乙');

  assert.ok(activeIndex >= 0 && activeIndex < archiveIndex);
  assert.ok(doneIndex >= 0 && doneIndex < archiveIndex);
  assert.ok(archiveIndex >= 0 && archiveIndex < expiredAIndex);
  assert.ok(expiredAIndex < expiredBIndex);
  assert.strictEqual((html.match(/再练一次/g) || []).length, 2);
  assert.strictEqual((html.match(/plan-edit-btn/g) || []).length, 2);
  assert.ok(html.includes("{copyFrom: 'expired-a'}"));
  assert.ok(html.includes("{copyFrom: 'expired-b'}"));
});

test('已复制的往期项目显示已创建新计划，不再显示再练一次', () => {
  const newPlan = makePlan('new-plan', '新一轮计划', 'not_started');
  newPlan.recreatedFrom = 'expired-copy';
  const html = renderExpandedPlans([
    makePlan('expired-copy', '已复制的往期项目', 'expired'),
    newPlan,
    makePlan('expired-other', '尚未复制的往期项目', 'expired')
  ]);

  assert.ok(html.includes('已创建新计划'));
  assert.ok(!html.includes("{copyFrom: 'expired-copy'}"));
  assert.ok(html.includes("{copyFrom: 'expired-other'}"));
  assert.strictEqual((html.match(/再练一次/g) || []).length, 1);
});

test('只有往期计划时仍保留归档并提示暂无当前计划', () => {
  const html = renderExpandedPlans([makePlan('expired', '仅往期项目', 'expired')]);

  assert.ok(html.includes('暂无当前计划'));
  assert.ok(html.includes('往期计划'));
  assert.ok(html.includes('仅往期项目'));
  assert.ok(html.includes('再练一次'));
  assert.ok(!html.includes('plan-edit-btn'));
  assert.ok(html.includes('plan-del-btn'));
  assert.ok(!html.includes('暂无计划，点击上方按钮创建'));
});

test('往期计划默认收起，只显示标题和箭头', () => {
  const html = createHome([
    makePlan('active', '进行中的计划', 'active'),
    makePlan('expired', '过往计划', 'expired')
  ]).render();

  assert.ok(html.includes('往期计划'));
  assert.ok(html.includes('section-toggle'));
  assert.ok(html.includes('section-arrow'));
  assert.ok(!html.includes('section-arrow is-open'));
  assert.ok(html.includes('进行中的计划'));
  assert.ok(!html.includes('过往计划</div>'));
  assert.ok(!html.includes('再练一次'));
});

test('点击箭头展开往期计划，再次点击收起', () => {
  const home = createHome([makePlan('expired', '过往计划', 'expired')]);

  assert.ok(!home.render().includes('再练一次'));

  home.App.views._toggleArchiveExpand();
  const expanded = home.render();
  assert.ok(expanded.includes('section-arrow is-open'));
  assert.ok(expanded.includes('再练一次'));
  assert.strictEqual(home.store.studentArchiveExpanded, '1');

  home.App.views._toggleArchiveExpand();
  const collapsed = home.render();
  assert.ok(!collapsed.includes('section-arrow is-open'));
  assert.ok(!collapsed.includes('再练一次'));
  assert.strictEqual(home.store.studentArchiveExpanded, '0');
});

test('首页展开最多显示 3 条往期计划，并提示去我的查看', () => {
  const plans = [];
  for (let i = 1; i <= 7; i++) plans.push(makePlan('expired-' + i, '往期计划第' + i + '个', 'expired'));
  const home = createHome(plans);
  home.store.studentArchiveExpanded = '1';
  const html = home.render();

  assert.ok(html.includes('往期计划第1个'));
  assert.ok(html.includes('往期计划第3个'));
  assert.ok(!html.includes('往期计划第4个'));
  assert.ok(!html.includes('往期计划第7个'));
  assert.ok(html.includes('需要查看更多往期计划请前往我的-往期计划查看'));
  assert.strictEqual((html.match(/class="plan-card"/g) || []).length, 3);
});

test('往期计划不超过 3 条时不显示查看更多提示', () => {
  const home = createHome([
    makePlan('expired-1', '往期一', 'expired'),
    makePlan('expired-2', '往期二', 'expired'),
    makePlan('expired-3', '往期三', 'expired')
  ]);
  home.store.studentArchiveExpanded = '1';
  const html = home.render();

  assert.ok(html.includes('往期一'));
  assert.ok(html.includes('往期三'));
  assert.ok(!html.includes('需要查看更多往期计划'));
});

test('往期计划超过 3 条时显示提示', () => {
  const home = createHome([
    makePlan('expired-1', '往期一', 'expired'),
    makePlan('expired-2', '往期二', 'expired'),
    makePlan('expired-3', '往期三', 'expired'),
    makePlan('expired-4', '往期四', 'expired')
  ]);
  home.store.studentArchiveExpanded = '1';
  const html = home.render();

  assert.strictEqual((html.match(/class="plan-card"/g) || []).length, 3);
  assert.ok(html.includes('需要查看更多往期计划请前往我的-往期计划查看'));
});

test('我的-往期计划页显示全部已到期项目', () => {
  const plans = [];
  for (let i = 1; i <= 7; i++) plans.push(makePlan('expired-' + i, '往期计划第' + i + '个', 'expired'));
  plans.push(makePlan('active', '进行中的计划', 'active'));

  const html = renderArchivePlans(plans);

  assert.strictEqual((html.match(/class="plan-card"/g) || []).length, 7);
  assert.ok(html.includes('往期计划第7个'));
  assert.ok(!html.includes('进行中的计划'));
  assert.ok(!html.includes('需要查看更多往期计划'));
  assert.ok(html.includes('再练一次'));
});
