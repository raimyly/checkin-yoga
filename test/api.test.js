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
