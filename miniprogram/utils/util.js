/* 日期工具：不用 Date 字符串解析，避免 iOS / 部分内核解析失败 */
function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

function fmt(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function parse(s) {
  var p = String(s).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function addDays(s, n) {
  var d = parse(s);
  d.setDate(d.getDate() + n);
  return fmt(d);
}

/* '2026-12-11' -> '12/11' */
function md(s) {
  return s.slice(5).replace('-', '/');
}

/* 2026-11-30 15:20 */
function now() {
  var d = new Date();
  return fmt(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function today() {
  return fmt(new Date());
}

function diffDays(a, b) {
  return Math.round((parse(b) - parse(a)) / 86400000);
}

module.exports = {
  fmt: fmt,
  addDays: addDays,
  md: md,
  now: now,
  today: today,
  diffDays: diffDays,
  parse: parse
};
