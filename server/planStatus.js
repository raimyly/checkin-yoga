// 判断进行中的计划是否已超过周期（周期结束当天仍可打卡）
function isPlanExpired(plan, now = Date.now()) {
  if (!plan || plan.status !== 'active' || !plan.started_at || plan.period_unit === 'infinite') {
    return false;
  }

  const count = Number(plan.period_count) || 1;
  const start = new Date(plan.started_at);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);

  if (plan.period_unit === 'week') end.setDate(end.getDate() + count * 7 - 1);
  else if (plan.period_unit === 'month') end.setMonth(end.getMonth() + count);
  else if (plan.period_unit === 'year') end.setFullYear(end.getFullYear() + count);
  else if (plan.period_unit === 'day') end.setDate(end.getDate() + count - 1);
  else return false;

  end.setHours(23, 59, 59, 999);
  return now > end.getTime();
}

module.exports = { isPlanExpired };
