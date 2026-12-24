// SQLite 数据库初始化
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

// 确保 data 目录存在（测试用内存库 DB_PATH=:memory: 时跳过）
const dataDir = path.join(__dirname, '..', 'data');
if (!process.env.DB_PATH && !fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.DB_PATH || path.join(dataDir, 'yoga.db');
const db = new Database(dbPath);

// WAL 模式提升并发
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ---------- 建表 ----------
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  actions TEXT NOT NULL,
  period_count INTEGER NOT NULL DEFAULT 1,
  period_unit TEXT NOT NULL DEFAULT 'day',
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'active', 'done')),
  started_at INTEGER,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id INTEGER NOT NULL,
  plan_name TEXT NOT NULL,
  action_id TEXT NOT NULL,
  action_desc TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 0,
  media_url TEXT,
  date TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  plan_id INTEGER NOT NULL,
  plan_name TEXT NOT NULL,
  student_user_id INTEGER NOT NULL,
  teacher_user_id INTEGER,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE,
  FOREIGN KEY (student_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (teacher_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_plans_user ON plans(user_id);
CREATE INDEX IF NOT EXISTS idx_checkins_user_date ON checkins(user_id, date);
CREATE INDEX IF NOT EXISTS idx_checkins_plan ON checkins(plan_id);
CREATE INDEX IF NOT EXISTS idx_checkins_action_date ON checkins(plan_id, action_id, date, user_id);
CREATE INDEX IF NOT EXISTS idx_comments_match ON comments(date, plan_id, student_user_id);
CREATE INDEX IF NOT EXISTS idx_comments_student ON comments(student_user_id);
`);

// ---------- 追加迁移 ----------
// 记录「再练一次」新计划的来源，已有数据库启动时自动补列
const planColumns = db.prepare('PRAGMA table_info(plans)').all();
if (!planColumns.some(function (column) { return column.name === 'recreated_from'; })) {
  db.exec('ALTER TABLE plans ADD COLUMN recreated_from INTEGER');
}

// ---------- 预设 admin 账号 ----------
(function ensureAdmin() {
  const row = db.prepare("SELECT id FROM users WHERE username = 'admin'").get();
  if (!row) {
    const hash = bcrypt.hashSync('123456', 10);
    db.prepare(`
      INSERT INTO users (username, password_hash, nickname, role, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run('admin', hash, '管理员', 'admin', Date.now());
    console.log('[db] 预设 admin 账号已创建（密码 123456）');
  }
})();

module.exports = db;
