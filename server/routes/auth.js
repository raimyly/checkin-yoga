// 认证路由
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { createToken, revokeToken, requireAuth } = require('../middleware');

const router = express.Router();

// 公开：老师限额检查
router.get('/teacher-count', (req, res) => {
  const row = db.prepare("SELECT COUNT(*) as n FROM users WHERE role = 'teacher' AND disabled = 0").get();
  res.json({ count: row.n, slots: 1 });
});

// 注册（只开放 teacher / student，teacher 限 1）
router.post('/register', (req, res) => {
  const { username, password, nickname, role } = req.body || {};

  // 基础校验
  if (!username || !password || !nickname || !role) {
    return res.status(400).json({ error: '请填写完整信息' });
  }
  if (role !== 'teacher' && role !== 'student') {
    return res.status(400).json({ error: '注册角色只能是老师或学员' });
  }
  if (username.length < 2 || username.length > 20) {
    return res.status(400).json({ error: '用户名长度 2-20 位' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: '密码至少 6 位' });
  }
  if (nickname.length > 20) {
    return res.status(400).json({ error: '昵称不超过 20 字' });
  }

  // username 唯一
  const exist = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exist) {
    return res.status(400).json({ error: '该用户名已被占用' });
  }

  // teacher 限额 1
  if (role === 'teacher') {
    const count = db.prepare("SELECT COUNT(*) as n FROM users WHERE role = 'teacher' AND disabled = 0").get().n;
    if (count >= 1) {
      return res.status(400).json({ error: '老师名额已满（仅开放 1 位老师）' });
    }
  }

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`
    INSERT INTO users (username, password_hash, nickname, role, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(username, hash, nickname, role, Date.now());

  const token = createToken(info.lastInsertRowid);
  res.json({
    ok: true,
    token,
    user: { id: info.lastInsertRowid.toString(), username, nickname, role }
  });
});

// 登录
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: '请输入用户名和密码' });
  }

  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!row) return res.status(401).json({ error: '用户名或密码错误' });
  if (row.disabled) return res.status(403).json({ error: '账号已被禁用，请联系管理员' });

  const ok = bcrypt.compareSync(password, row.password_hash);
  if (!ok) return res.status(401).json({ error: '用户名或密码错误' });

  const token = createToken(row.id);
  res.json({
    ok: true,
    token,
    user: { id: row.id.toString(), username: row.username, nickname: row.nickname, role: row.role }
  });
});

// 登出
router.post('/logout', requireAuth, (req, res) => {
  revokeToken(req.token);
  res.json({ ok: true });
});

// 获取当前用户信息
router.get('/me', requireAuth, (req, res) => {
  res.json({
    id: req.user.id.toString(),
    username: req.user.username,
    nickname: req.user.nickname,
    role: req.user.role
  });
});

// 修改密码（登录后自己改）
router.post('/change-password', requireAuth, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ error: '请填写旧密码和新密码' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: '新密码至少 6 位' });
  }

  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(oldPassword, row.password_hash)) {
    return res.status(400).json({ error: '旧密码不正确' });
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
  res.json({ ok: true });
});

// 修改昵称（登录后自己改）
router.put('/nickname', requireAuth, (req, res) => {
  const { nickname } = req.body || {};
  if (!nickname || !nickname.trim()) {
    return res.status(400).json({ error: '昵称不能为空' });
  }
  if (nickname.length > 20) {
    return res.status(400).json({ error: '昵称最多 20 字' });
  }
  db.prepare('UPDATE users SET nickname = ? WHERE id = ?').run(nickname.trim(), req.user.id);
  res.json({ ok: true, nickname: nickname.trim() });
});

module.exports = router;
