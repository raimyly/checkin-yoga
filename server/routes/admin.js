// 管理员路由：用户管理
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware');

const router = express.Router();

// 所有 admin 路由都需要登录 + admin 角色
router.use(requireAuth, requireAdmin);

// 用户列表
router.get('/users', (req, res) => {
  const rows = db.prepare(`
    SELECT id, username, nickname, role, disabled, created_at
    FROM users
    ORDER BY created_at DESC
  `).all();
  res.json(rows.map(r => ({
    id: r.id.toString(),
    username: r.username,
    nickname: r.nickname,
    role: r.role,
    disabled: !!r.disabled,
    created_at: r.created_at
  })));
});

// 重置某用户密码为 123456
router.post('/users/:id/reset-password', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '用户不存在' });
  if (id === req.user.id) return res.status(400).json({ error: '不能用此接口重置自己的密码' });

  const hash = bcrypt.hashSync('123456', 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id);
  res.json({ ok: true, message: '密码已重置为 123456' });
});

// 禁用/启用用户
router.post('/users/:id/toggle-disable', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT disabled, role FROM users WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '用户不存在' });
  if (row.role === 'admin') return res.status(400).json({ error: '不能禁用管理员' });
  if (id === req.user.id) return res.status(400).json({ error: '不能禁用自己' });

  const newVal = row.disabled ? 0 : 1;
  db.prepare('UPDATE users SET disabled = ? WHERE id = ?').run(newVal, id);
  res.json({ ok: true, disabled: !!newVal });
});

// 删除用户（级联删除 plans/checkins/comments）
router.delete('/users/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '用户不存在' });
  if (row.role === 'admin') return res.status(400).json({ error: '不能删除管理员' });
  if (id === req.user.id) return res.status(400).json({ error: '不能删除自己' });

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
