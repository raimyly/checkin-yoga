// 简单 token 鉴权（内存 Map，后期可换 JWT）
const db = require('./db');

// token -> userId
const tokens = new Map();

function createToken(userId) {
  const token = 'tk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  tokens.set(token, userId);
  return token;
}

function revokeToken(token) {
  if (token) tokens.delete(token);
}

function resolveUser(token) {
  const userId = tokens.get(token);
  if (!userId) return null;
  const row = db.prepare('SELECT id, username, nickname, role, disabled FROM users WHERE id = ?').get(userId);
  if (!row || row.disabled) return null;
  return row;
}

// 从 Authorization header 或 query string 取 token
function _extractToken(req) {
  const auth = req.headers['authorization'] || req.headers['Authorization'];
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7);
  if (req.query && req.query.token) return req.query.token;
  return null;
}

function requireAuth(req, res, next) {
  const token = _extractToken(req);
  const user = token ? resolveUser(token) : null;
  if (!user) {
    return res.status(401).json({ error: '未登录或登录已过期' });
  }
  req.user = user;
  req.token = token;
  next();
}

function requireTeacher(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '未登录' });
  if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
    return res.status(403).json({ error: '老师权限需要老师或管理员角色' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '未登录' });
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: '需要管理员权限' });
  }
  next();
}

module.exports = {
  createToken,
  revokeToken,
  resolveUser,
  requireAuth,
  requireTeacher,
  requireAdmin
};
