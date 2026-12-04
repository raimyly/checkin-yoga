// 老师点评路由
const express = require('express');
const db = require('../db');
const { requireAuth, requireTeacher } = require('../middleware');

const router = express.Router();
router.use(requireAuth);

function _rowToComment(row) {
  return {
    id: row.id.toString(),
    date: row.date,
    planId: row.plan_id.toString(),
    planName: row.plan_name,
    studentUserId: row.student_user_id.toString(),
    teacherUserId: row.teacher_user_id ? row.teacher_user_id.toString() : null,
    content: row.content,
    createdAt: row.created_at,
    studentName: row.student_name,
    teacherName: row.teacher_name
  };
}

// GET /api/comments?date=&planId=&studentUserId=
// 老师按组合查；学生只看自己的
router.get('/', (req, res) => {
  const { date, planId, studentUserId } = req.query;
  const me = req.user;

  let sql = `
    SELECT c.*,
      COALESCE(su.nickname, su.username) AS student_name,
      COALESCE(tu.nickname, tu.username) AS teacher_name
    FROM comments c
    JOIN users su ON su.id = c.student_user_id
    LEFT JOIN users tu ON tu.id = c.teacher_user_id
    WHERE 1=1
  `;
  const params = [];

  if (me.role === 'student') {
    sql += ' AND c.student_user_id = ?';
    params.push(me.id);
  } else if (studentUserId) {
    sql += ' AND c.student_user_id = ?';
    params.push(parseInt(studentUserId, 10));
  }

  if (date) { sql += ' AND c.date = ?'; params.push(date); }
  if (planId) { sql += ' AND c.plan_id = ?'; params.push(parseInt(planId, 10)); }

  sql += ' ORDER BY c.created_at ASC';
  const rows = db.prepare(sql).all(...params);
  res.json(rows.map(_rowToComment));
});

// GET /api/comments/student — 学生看自己的全部点评（倒序）
router.get('/mine', (req, res) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ error: '仅学员可访问' });
  }
  const rows = db.prepare(`
    SELECT c.*,
      COALESCE(su.nickname, su.username) AS student_name,
      COALESCE(tu.nickname, tu.username) AS teacher_name
    FROM comments c
    JOIN users su ON su.id = c.student_user_id
    LEFT JOIN users tu ON tu.id = c.teacher_user_id
    WHERE c.student_user_id = ?
    ORDER BY c.created_at DESC
  `).all(req.user.id);
  res.json(rows.map(_rowToComment));
});

// GET /api/comments/all-sorted — 老师/管理员看全部
router.get('/all-sorted', (req, res) => {
  const me = req.user;
  if (me.role === 'student') {
    return res.status(403).json({ error: '无权访问' });
  }
  const rows = db.prepare(`
    SELECT c.*,
      COALESCE(su.nickname, su.username) AS student_name,
      COALESCE(tu.nickname, tu.username) AS teacher_name
    FROM comments c
    JOIN users su ON su.id = c.student_user_id
    LEFT JOIN users tu ON tu.id = c.teacher_user_id
    ORDER BY c.created_at DESC
    LIMIT 500
  `).all();
  res.json(rows.map(_rowToComment));
});

// POST /api/comments — 老师创建点评（👍 或文本）
router.post('/', requireTeacher, (req, res) => {
  const { date, planId, planName, studentUserId, content } = req.body || {};
  if (!date || !planId || !studentUserId || content === undefined || content === null || content === '') {
    return res.status(400).json({ error: '缺少必要字段' });
  }

  // 确认 plan 存在且属于该 student
  const plan = db.prepare('SELECT id FROM plans WHERE id = ? AND user_id = ?').get(
    parseInt(planId, 10), parseInt(studentUserId, 10)
  );
  if (!plan) return res.status(400).json({ error: '计划不存在或学员不匹配' });

  // 同 (date, planId, studentUserId, content) 防重复点赞
  if (content === '👍') {
    const dup = db.prepare(`
      SELECT id FROM comments
      WHERE date = ? AND plan_id = ? AND student_user_id = ? AND content = '👍'
    `).get(date, parseInt(planId, 10), parseInt(studentUserId, 10));
    if (dup) return res.status(400).json({ error: '已经点过赞了' });
  }

  const info = db.prepare(`
    INSERT INTO comments (date, plan_id, plan_name, student_user_id, teacher_user_id, content, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    date, parseInt(planId, 10), planName || '',
    parseInt(studentUserId, 10), req.user.id,
    content, Date.now()
  );

  const row = db.prepare(`
    SELECT c.*,
      COALESCE(su.nickname, su.username) AS student_name,
      COALESCE(tu.nickname, tu.username) AS teacher_name
    FROM comments c
    JOIN users su ON su.id = c.student_user_id
    LEFT JOIN users tu ON tu.id = c.teacher_user_id
    WHERE c.id = ?
  `).get(info.lastInsertRowid);
  res.json(_rowToComment(row));
});

// PATCH /api/comments/:id — 老师修改自己的文本点评
router.patch('/:id', requireTeacher, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '点评不存在' });
  if (row.teacher_user_id !== req.user.id) {
    return res.status(403).json({ error: '只能修改自己的点评' });
  }
  if (row.content === '👍') {
    return res.status(400).json({ error: '点赞不能修改' });
  }

  const { content } = req.body || {};
  if (!content) return res.status(400).json({ error: '内容不能为空' });

  db.prepare('UPDATE comments SET content = ? WHERE id = ?').run(content, id);
  const updated = db.prepare(`
    SELECT c.*,
      COALESCE(su.nickname, su.username) AS student_name,
      COALESCE(tu.nickname, tu.username) AS teacher_name
    FROM comments c
    JOIN users su ON su.id = c.student_user_id
    LEFT JOIN users tu ON tu.id = c.teacher_user_id
    WHERE c.id = ?
  `).get(id);
  res.json(_rowToComment(updated));
});

// DELETE /api/comments/:id — 老师删除自己的点评
router.delete('/:id', requireTeacher, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '点评不存在' });
  if (row.teacher_user_id !== req.user.id) {
    return res.status(403).json({ error: '只能删除自己的点评' });
  }
  db.prepare('DELETE FROM comments WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
