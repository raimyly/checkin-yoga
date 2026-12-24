// API 冒烟 / 集成测试（内存数据库，不落盘）
process.env.DB_PATH = ':memory:';

const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const app = require('../server/server');

test('健康检查返回 ok', async () => {
  const res = await request(app).get('/api/health');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.ok, true);
});

test('默认管理员账号可登录', async () => {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ username: 'admin', password: '123456' });
  assert.strictEqual(res.status, 200);
  assert.ok(res.body.token);
  assert.strictEqual(res.body.user.role, 'admin');
});

test('密码错误返回 401', async () => {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ username: 'admin', password: 'wrong-password' });
  assert.strictEqual(res.status, 401);
});

test('登录缺少参数返回 400', async () => {
  const res = await request(app).post('/api/auth/login').send({});
  assert.strictEqual(res.status, 400);
});

test('注册学员后可登录并访问 /me', async () => {
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ username: 'stu_ci', password: '123456', nickname: '测试学员', role: 'student' });
  assert.strictEqual(reg.status, 200);
  const token = reg.body.token;
  assert.ok(token);

  const me = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${token}`);
  assert.strictEqual(me.status, 200);
  assert.strictEqual(me.body.username, 'stu_ci');
  assert.strictEqual(me.body.role, 'student');
});

test('未带 token 访问 /me 返回 401', async () => {
  const res = await request(app).get('/api/auth/me');
  assert.strictEqual(res.status, 401);
});

test('注册参数不全返回 400', async () => {
  const res = await request(app).post('/api/auth/register').send({ username: 'x' });
  assert.strictEqual(res.status, 400);
});

test('未知 API 路径返回 404', async () => {
  const res = await request(app).get('/api/not-exists');
  assert.strictEqual(res.status, 404);
});

async function createStartedPlan(username, periodUnit, startedAt) {
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ username, password: '123456', nickname: '测试学员', role: 'student' });
  assert.strictEqual(reg.status, 200);
  const token = reg.body.token;

  const created = await request(app)
    .post('/api/plans')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: '测试计划',
      actions: [{ id: 'a1', desc: '下犬式', frequency: { type: 'daily' } }],
      periodCount: 1,
      periodUnit
    });
  assert.strictEqual(created.status, 200);

  const started = await request(app)
    .patch(`/api/plans/${created.body.id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ status: 'active', startedAt });
  assert.strictEqual(started.status, 200);

  return { token, planId: created.body.id };
}

test('超过周期的计划返回已到期并拒绝继续打卡', async () => {
  const { token, planId } = await createStartedPlan(
    'stu_expired', 'day', Date.now() - 3 * 24 * 60 * 60 * 1000
  );

  const plans = await request(app)
    .get('/api/plans')
    .set('Authorization', `Bearer ${token}`);
  assert.strictEqual(plans.status, 200);
  const plan = plans.body.find((item) => item.id === planId);
  assert.ok(plan);
  assert.strictEqual(plan.status, 'expired');

  const checkin = await request(app)
    .post('/api/checkins')
    .set('Authorization', `Bearer ${token}`)
    .send({
      planId,
      planName: '测试计划',
      actionId: 'a1',
      actionDesc: '下犬式',
      durationMinutes: 1,
      date: '2026-12-24'
    });
  assert.strictEqual(checkin.status, 400);
  assert.strictEqual(checkin.body.error, '计划已到期，不能继续打卡');
});

test('再练一次的新计划持久记录已到期来源', async () => {
  const { token, planId } = await createStartedPlan(
    'stu_recreated', 'day', Date.now() - 3 * 24 * 60 * 60 * 1000
  );

  const created = await request(app)
    .post('/api/plans')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: '新一轮计划',
      actions: [{ id: 'a1', desc: '下犬式', frequency: { type: 'daily' } }],
      periodCount: 1,
      periodUnit: 'week',
      recreatedFrom: planId
    });
  assert.strictEqual(created.status, 200);
  assert.strictEqual(created.body.recreatedFrom, planId);

  const plans = await request(app)
    .get('/api/plans')
    .set('Authorization', `Bearer ${token}`);
  assert.strictEqual(plans.status, 200);
  const saved = plans.body.find((item) => item.id === created.body.id);
  assert.ok(saved);
  assert.strictEqual(saved.recreatedFrom, planId);
});

test('打卡接口保存并修改秒级小数时长', async () => {
  const { token, planId } = await createStartedPlan('stu_seconds', 'infinite', Date.now());

  const created = await request(app)
    .post('/api/checkins')
    .set('Authorization', `Bearer ${token}`)
    .send({
      planId,
      planName: '测试计划',
      actionId: 'a1',
      actionDesc: '下犬式',
      durationMinutes: 1.5,
      date: '2026-12-24'
    });
  assert.strictEqual(created.status, 200);
  assert.strictEqual(created.body.durationMinutes, 1.5);

  const oneSecond = 1 / 60;
  const updated = await request(app)
    .put(`/api/checkins/${created.body.id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ durationMinutes: oneSecond });
  assert.strictEqual(updated.status, 200);
  assert.ok(Math.abs(updated.body.durationMinutes - oneSecond) < 1e-12);
});
