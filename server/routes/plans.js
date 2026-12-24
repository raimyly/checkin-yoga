// 计划路由
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware');
const { isPlanExpired } = require('../planStatus');

const router = express.Router();
router.use(requireAuth);

// row → 前端对象
function _rowToPlan(row) {
  let actions = [];
  try { actions = JSON.parse(row.actions); } catch (e) {}
  return {
    id: row.id.toString(),
    userId: row.user_id.toString(),
    userName: row.user_name,
    name: row.name,
    actions: actions,
    periodCount: row.period_count,
    periodUnit: row.period_unit,
    status: isPlanExpired(row) ? 'expired' : row.status,
    recreatedFrom: row.recreated_from === null || row.recreated_from === undefined ? null : row.recreated_from.toString(),
    startedAt: row.started_at,
    createdAt: row.created_at
  };
}

// GET /api/plans?userId=xxx
// 学生只看自己；老师/管理员可看指定 userId 或全部
router.get('/', (req, res) => {
  const { userId } = req.query;
  const me = req.user;

  let rows;
  if (me.role === 'student') {
    rows = db.prepare(`
      SELECT p.*, COALESCE(u.nickname, u.username) AS user_name
      FROM plans p JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?
      ORDER BY p.created_at DESC
    `).all(me.id);
  } else {
    // teacher / admin
    if (userId) {
      rows = db.prepare(`
        SELECT p.*, COALESCE(u.nickname, u.username) AS user_name
        FROM plans p JOIN users u ON u.id = p.user_id
        WHERE p.user_id = ?
        ORDER BY p.created_at DESC
      `).all(parseInt(userId, 10));
    } else {
      rows = db.prepare(`
        SELECT p.*, COALESCE(u.nickname, u.username) AS user_name
        FROM plans p JOIN users u ON u.id = p.user_id
        ORDER BY p.created_at DESC
      `).all();
    }
  }
  res.json(rows.map(_rowToPlan));
});

// GET /api/plans/:id
router.get('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare(`
    SELECT p.*, COALESCE(u.nickname, u.username) AS user_name
    FROM plans p JOIN users u ON u.id = p.user_id
    WHERE p.id = ?
  `).get(id);
  if (!row) return res.status(404).json({ error: '计划不存在' });

  // 权限
  if (req.user.role === 'student' && row.user_id !== req.user.id) {
    return res.status(403).json({ error: '无权查看' });
  }
  res.json(_rowToPlan(row));
});

// POST /api/plans — 学生创建
router.post('/', (req, res) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ error: '只有学员可以创建计划' });
  }
  const { name, actions, periodCount, periodUnit, recreatedFrom } = req.body || {};
  if (!name) return res.status(400).json({ error: '请填写计划名称' });
  if (!Array.isArray(actions) || actions.length === 0) {
    return res.status(400).json({ error: '请至少添加一个动作' });
  }

  let recreatedFromId = null;
  if (recreatedFrom !== undefined && recreatedFrom !== null && recreatedFrom !== '') {
    const sourcePlan = db.prepare('SELECT * FROM plans WHERE id = ? AND user_id = ?').get(
      parseInt(recreatedFrom, 10), req.user.id
    );
    if (!sourcePlan || !isPlanExpired(sourcePlan)) {
      return res.status(400).json({ error: '只能从自己的已到期计划再次创建' });
    }
    recreatedFromId = sourcePlan.id;
  }

  const info = db.prepare(`
    INSERT INTO plans (user_id, name, actions, period_count, period_unit, status, recreated_from, created_at)
    VALUES (?, ?, ?, ?, ?, 'not_started', ?, ?)
  `).run(
    req.user.id, name, JSON.stringify(actions), periodCount || 1, periodUnit || 'day', recreatedFromId, Date.now()
  );

  const row = db.prepare(`
    SELECT p.*, COALESCE(u.nickname, u.username) AS user_name
    FROM plans p JOIN users u ON u.id = p.user_id
    WHERE p.id = ?
  `).get(info.lastInsertRowid);
  res.json(_rowToPlan(row));
});

// PATCH /api/plans/:id — 学生更新自己的计划
router.patch('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT * FROM plans WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '计划不存在' });

  if (req.user.role === 'student' && row.user_id !== req.user.id) {
    return res.status(403).json({ error: '无权修改' });
  }

  const { name, actions, periodCount, periodUnit, status, startedAt } = req.body || {};
  const updates = [];
  const vals = [];
  if (name !== undefined) { updates.push('name = ?'); vals.push(name); }
  if (actions !== undefined) { updates.push('actions = ?'); vals.push(JSON.stringify(actions)); }
  if (periodCount !== undefined) { updates.push('period_count = ?'); vals.push(periodCount); }
  if (periodUnit !== undefined) { updates.push('period_unit = ?'); vals.push(periodUnit); }
  if (status !== undefined) { updates.push('status = ?'); vals.push(status); }
  if (startedAt !== undefined) { updates.push('started_at = ?'); vals.push(startedAt); }

  if (updates.length === 0) return res.json(_rowToPlan(row));

  vals.push(id);
  db.prepare(`UPDATE plans SET ${updates.join(', ')} WHERE id = ?`).run(...vals);

  const updated = db.prepare(`
    SELECT p.*, COALESCE(u.nickname, u.username) AS user_name
    FROM plans p JOIN users u ON u.id = p.user_id
    WHERE p.id = ?
  `).get(id);
  res.json(_rowToPlan(updated));
});

// DELETE /api/plans/:id — 学生删除自己的计划（级联删 checkins/comments）
router.delete('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.prepare('SELECT * FROM plans WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: '计划不存在' });

  if (req.user.role === 'student' && row.user_id !== req.user.id) {
    return res.status(403).json({ error: '无权删除' });
  }

  db.prepare('DELETE FROM plans WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
