// 「再练一次」复制计划预填测试（用 VM 加载原生创建计划视图）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'views', 'createPlan.js'), 'utf8');

function createHarness() {
  const sourcePlan = {
    id: 'p1',
    name: '晨间瑜伽',
    status: 'expired',
    periodCount: 2,
    periodUnit: 'month',
    period: { num: 2, unit: 'month' },
    actions: [
      {
        id: 'a1',
        desc: '下犬式',
        mediaDataUrl: 'data:image/png;base64,image-data',
        frequency: { type: 'weekly_days', days: [1, 3, 5] }
      },
      {
        id: 'a2',
        desc: '视频动作',
        mediaDataUrl: 'data:video/mp4;base64,video-data',
        frequency: { type: 'interval', days: 2 }
      }
    ]
  };
  const originalSnapshot = JSON.stringify(sourcePlan);
  const appEl = { innerHTML: '' };
  const elements = { app: appEl };
  let addedPlan = null;
  let updateCalls = 0;
  let destination = '';

  const App = {
    views: {},
    router: {
      params: { copyFrom: 'p1' },
      getParams() { return this.params; },
      go(viewName) { destination = viewName; }
    },
    storage: {
      getPlanById(id) { return id === 'p1' ? sourcePlan : null; },
      async addPlan(plan) {
        addedPlan = JSON.parse(JSON.stringify(plan));
        return plan;
      },
      async updatePlan() { updateCalls++; }
    },
    state: { setToast() {} }
  };

  const context = {
    App,
    document: {
      getElementById(id) { return elements[id] || null; },
      querySelector() { return null; }
    },
    getMediaType(dataUrl) { return dataUrl.indexOf('data:video/') === 0 ? 'video' : 'image'; },
    alert(message) { throw new Error('意外提示：' + message); },
    console
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  App.views.createPlan();

  return {
    App,
    appEl,
    sourcePlan,
    setFormValues(values) {
      elements['goal-name'] = { value: values.name };
      elements['period-num'] = { value: values.periodNum, disabled: false };
      elements['period-unit'] = { value: values.periodUnit };
    },
    getAddedPlan() { return addedPlan; },
    getUpdateCalls() { return updateCalls; },
    getDestination() { return destination; },
    assertSourceUnchanged() { assert.strictEqual(JSON.stringify(sourcePlan), originalSnapshot); }
  };
}

test('再练一次完整预填原计划，但不自动创建或修改', () => {
  const h = createHarness();
  const html = h.appEl.innerHTML;

  assert.strictEqual(h.getAddedPlan(), null);
  assert.strictEqual(h.getUpdateCalls(), 0);
  assert.ok(html.includes('value="晨间瑜伽"'));
  assert.ok(html.includes('下犬式'));
  assert.ok(html.includes('每周一、三、五'));
  assert.ok(html.includes('每隔2天'));
  assert.ok(html.includes('data:image/png;base64,image-data'));
  assert.ok(html.includes('<video class="action-thumb" src="data:video/mp4;base64,video-data"'));
  assert.ok(html.includes('<option value="month" selected>月</option>'));
  assert.ok(html.includes('value="2"'));
  assert.ok(html.includes('>创建计划</button>'));
  assert.ok(!html.includes('>保存修改</button>'));
  h.assertSourceUnchanged();
});

test('确认修改副本后只创建新计划，原到期计划保持不变', async () => {
  const h = createHarness();
  h.setFormValues({ name: '调整后的计划', periodNum: '3', periodUnit: 'week' });
  h.App.views._removeAction(0);
  await h.App.views._savePlan();

  const added = h.getAddedPlan();
  assert.ok(added);
  assert.strictEqual(added.name, '调整后的计划');
  assert.strictEqual(added.periodCount, 3);
  assert.strictEqual(added.periodUnit, 'week');
  assert.strictEqual(added.recreatedFrom, 'p1');
  assert.strictEqual(added.actions.length, 1);
  assert.strictEqual(added.actions[0].id, 'a2');
  assert.strictEqual(added.actions[0].mediaDataUrl, 'data:video/mp4;base64,video-data');
  assert.strictEqual(h.getUpdateCalls(), 0);
  assert.strictEqual(h.getDestination(), 'studentHome');
  assert.strictEqual(h.sourcePlan.actions.length, 2);
  h.assertSourceUnchanged();
});
