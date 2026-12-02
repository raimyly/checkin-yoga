// 日程生成：按动作频率判断某天是否该练
App.schedule = (function () {
  // 将日期转为 YYYY-MM-DD（本地时区）
  function ymd(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, '0');
    var d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  // 今天是周几（JS getDay: 0=周日 ... 6=周六）
  // 转为 1-7（1=周一 ... 7=周日），与创建时存的 weekday 值一致
  function todayWeekday() {
    var d = new Date().getDay();
    return d === 0 ? 7 : d;
  }

  // 判断某个动作在某日期是否该练
  // action.frequency: {type, count?, days?}
  function isDueOn(action, date) {
    var f = action.frequency;
    if (!f) return false;

    if (f.type === 'daily') {
      return true;
    }

    if (f.type === 'weekly_days') {
      // days 存的是 1-7（周一~周日）
      var w = date.getDay() === 0 ? 7 : date.getDay();
      return f.days.indexOf(w) >= 0;
    }

    if (f.type === 'interval') {
      // 每隔 N 天：从计划开始日起算，间隔天数命中则练
      // 这里需要开始日期，由调用方传入 startDate
      return null; // 特殊，需 startDate，用 isDueOnWithStart
    }

    if (f.type === 'weekly_count') {
      // 每周N次，不自动分配，用户自行安排 -> 默认每天都允许练
      // 达标与否由"本周已完成次数"判断，这里仅表示"今天可以练"
      return true;
    }

    return false;
  }

  // 带开始日的判断（interval 类型需要）
  function isDueWithStart(action, date, startDate) {
    var f = action.frequency;
    if (!f) return false;
    if (f.type === 'interval') {
      var ms = date.getTime() - startDate.getTime();
      var days = Math.floor(ms / (1000 * 60 * 60 * 24));
      if (days < 0) return false;
      return days % f.days === 0;
    }
    return isDueOn(action, date);
  }

  // 计算周期结束日（含）。infinite 返回 null
  function periodEndDate(startDate, period) {
    if (period.unit === 'infinite') return null;
    var end = new Date(startDate);
    if (period.unit === 'week') end.setDate(end.getDate() + period.num * 7 - 1);
    else if (period.unit === 'month') end.setMonth(end.getMonth() + period.num);
    else if (period.unit === 'year') end.setFullYear(end.getFullYear() + period.num);
    return end;
  }

  // 判断今天是否在周期内
  function isWithinPeriod(startDate, period) {
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var s = new Date(startDate);
    s.setHours(0, 0, 0, 0);
    if (today < s) return false;
    var end = periodEndDate(s, period);
    if (!end) return true; // infinite
    end.setHours(23, 59, 59, 999);
    return today <= end;
  }

  return {
    ymd: ymd,
    todayWeekday: todayWeekday,
    isDueWithStart: isDueWithStart,
    isWithinPeriod: isWithinPeriod,
    periodEndDate: periodEndDate
  };
})();
