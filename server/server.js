// Express 入口
const path = require('path');
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// API 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/plans', require('./routes/plans'));
app.use('/api/checkins', require('./routes/checkins'));
app.use('/api/comments', require('./routes/comments'));

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: Date.now() });
});

// 静态文件（前端）
const publicDir = path.join(__dirname, '..');
app.use(express.static(publicDir));

// 前端 SPA fallback：未匹配路径返回 index.html（Express 5 用 {*path} 语法）
app.get('/{*path}', (req, res) => {
  if (req.path.startsWith('/api/')) { res.status(404).json({ error: '接口不存在' }); return; }
  res.sendFile(path.join(publicDir, 'index.html'));
});

// 统一错误处理
app.use((err, req, res, next) => {
  console.error('[server] error:', err);
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

// 获取本机局域网 IP（给手机访问用）
function getLocalIP() {
  const os = require('os');
  const ifaces = os.networkInterfaces();
  for (const name in ifaces) {
    for (const net of ifaces[name]) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return null;
}

// 仅在直接运行时启动监听；被测试 import 时只导出 app
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    const localIP = getLocalIP();
    console.log(`\n🚀 瑜伽打卡服务已启动`);
    console.log(`   本机访问: http://localhost:${PORT}`);
    if (localIP) console.log(`   手机访问: http://${localIP}:${PORT}`);
    console.log(`   数据文件: ${path.join(__dirname, '..', 'data', 'yoga.db')}`);
    console.log(`   默认管理员: admin / 123456\n`);
  });
}

module.exports = app;
