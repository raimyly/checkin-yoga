// 打卡记录路由
const express = require('express');
const db = require('../db');
const { requireAuth, requireTeacher } = require('../middleware');
const { isPlanExpired } = require('../planStatus');

const router = express.Router();
router.use(requireAuth);

function _rowToCheckin(row) {
  return {
    id: row.id.toString(),
    planId: row.plan_id.toString(),
    planName: row.plan_name,
    actionId: row.action_id,
    actionDesc: row.action_desc,
    durationMinutes: row.duration_minutes,
    mediaUrl: row.media_url,
    date: row.date,
    userId: row.user_id.toString(),
    userName: row.user_name,
    createdAt: row.created_at
  };
}

// GET /api/checkins?date=&planId=&userId=
// 学生只看自己；老师/管理员可按 userId 查
router.get('/', (req, res) => {
  const { date, planId, userId } = req.query;
  const me = req.user;

  let sql = `
    SELECT c.*, COALESCE(u.nickname, u.username) AS user_name
    FROM checkins c JOIN users u ON u.id = c.user_id
    WHERE 1=1
  `;
  const params = [];

  if (me.role === 'student') {
    sql += ' AND c.user_id = ?';
    params.push(me.id);
  } else if (userId) {
    sql += ' AND c.user_id = ?';
    params.push(parseInt(userId, 10));
  }

  if (date) { sql += ' AND c.date = ?'; params.push(date); }
  if (planId) { sql += ' AND c.plan_id = ?'; params.push(parseInt(planId, 10)); }

  sql += ' ORDER BY c.created_at DESC';
  const rows = db.prepare(sql).all(...params);
  res.json(rows.map(_rowToCheckin));
});

// GET /api/checkins/same-day?planId=&actionId=&date=
// 检查某学员某动作某天是否已打卡
router.get('/same-day', (req, res) => {
  const { planId, actionId, date } = req.query;
  if (!planId || !actionId || !date) {
    return res.status(400).json({ error: '缺少参数 planId/actionId/date' });
  }
  const me = req.user;
  let sql = `
    SELECT id FROM checkins
    WHERE plan_id = ? AND action_id = ? AND date = ?
  `;
  const params = [parseInt(planId, 10), actionId, date];
  if (me.role === 'student') {
    sql += ' AND user_id = ?';
    params.push(me.id);
  }
  const row = db.prepare(sql).get(...params);
  res.json({ checked: !!row });
});

// GET /api/checkins/all-sorted?userId=
router.get('/all-sorted', (req, res) => {
  const { userId } = req.query;
  const me = req.user;

  let sql = `
    SELECT c.*, COALESCE(u.nickname, u.username) AS user_name
    FROM checkins c JOIN users u ON u.id = c.user_id
    WHERE 1=1
  `;
  const params = [];
  if (me.role === 'student') {
    sql += ' AND c.user_id = ?';
    params.push(me.id);
  } else if (userId) {
    sql += ' AND c.user_id = ?';
    params.push(parseInt(userId, 10));
  }
  sql += ' ORDER BY c.created_at DESC LIMIT 500';
  const rows = db.prepare(sql).all(...params);
  res.json(rows.map(_rowToCheckin));
});

// POST /api/checkins — 学生创建打卡
router.post('/', (req, res) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ error: '只有学员可以打卡' });
  }
  const { planId, planName, actionId, actionDesc, durationMinutes, mediaUrl, date } = req.body || {};
  if (!planId || !actionId || !actionDesc || !date) {
    return res.status(400).json({ error: '缺少必要字段' });
  }
  const parsedDuration = Number(durationMinutes);
  if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
    return res.status(400).json({ error: '练习时长必须大于 0' });
  }

  // 确认计划属于当前用户且未到期
  const plan = db.prepare('SELECT * FROM plans WHERE id = ? AND user_id = ?').get(
    parseInt(planId, 10), req.user.id
  );
  if (!plan) return res.status(400).json({ error: '计划不存在或无权打卡' });
  if (isPlanExpired(plan)) return res.status(400).json({ error: '计划已到期，不能继续打卡' });

  // 防重复打卡（同 plan + action + date）
  const dup = db.prepare(`
    SELECT id FROM checkins
    WHERE plan_id = ? AND action_id = ? AND date = ? AND user_id = ?
  `).get(parseInt(planId, 10), actionId, date, req.user.id);
  if (dup) return res.status(400).json({ error: '今天这个动作已经打过卡了' });

  const info = db.prepare(`
    INSERT INTO checkins (plan_id, plan_name, action_id, action_desc, duration_minutes, media_url, date, user_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    parseInt(planId, 10), planName || '', actionId, actionDesc,
    parsedDuration, mediaUrl || null, date, req.user.id, Date.now()
  );

  const row = db.prepare(`
    SELECT c.*, COALESCE(u.nickname, u.username) AS user_name
    FROM checkins c JOIN users u ON u.id = c.user_id
    WHERE c.id = ?
  `).get(info.lastInsertRowid);
  res.json(_rowToCheckin(row));
});

// PUT /api/checkins/:id — 学生修改自己的打卡（时长、媒体）
router.put('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT * FROM checkins WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '打卡记录不存在' });

  // 只有学员自己能改
  if (req.user.role === 'student' && row.user_id !== req.user.id) {
    return res.status(403).json({ error: '无权修改' });
  }
  if (req.user.role !== 'student') {
    return res.status(403).json({ error: '只有学员可以修改打卡' });
  }

  const { durationMinutes, mediaUrl } = req.body || {};
  // 允许只改其中一个字段
  if (durationMinutes !== undefined && durationMinutes !== null) {
    if (typeof durationMinutes !== 'number' || !Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      return res.status(400).json({ error: '练习时长必须大于 0' });
    }
  }

  db.prepare(`
    UPDATE checkins SET
      duration_minutes = COALESCE(?, duration_minutes),
      media_url = ?
    WHERE id = ?
  `).run(
    durationMinutes !== undefined && durationMinutes !== null ? durationMinutes : null,
    mediaUrl !== undefined ? mediaUrl : row.media_url,
    id
  );

  const updated = db.prepare(`
    SELECT c.*, COALESCE(u.nickname, u.username) AS user_name
    FROM checkins c JOIN users u ON u.id = c.user_id
    WHERE c.id = ?
  `).get(id);
  res.json(_rowToCheckin(updated));
});

// DELETE /api/checkins/:id — 学生删自己的打卡
router.delete('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT * FROM checkins WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '打卡记录不存在' });

  if (req.user.role === 'student' && row.user_id !== req.user.id) {
    return res.status(403).json({ error: '无权删除' });
  }
  if (req.user.role === 'teacher') {
    return res.status(403).json({ error: '老师不能删除打卡记录' });
  }

  db.prepare('DELETE FROM checkins WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
