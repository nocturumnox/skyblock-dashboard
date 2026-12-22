// NEU writes perk costs and values as small Lisp expressions, e.g. "(pow (+ level 2) 3.05)". This evaluates the forms it uses.
const FNS = {
  '+': (...a) => a.reduce((x, y) => x + y, 0), '-': (a, ...b) => (b.length ? b.reduce((x, y) => x - y, a) : -a),
  '*': (...a) => a.reduce((x, y) => x * y, 1), '/': (a, b) => a / b, pow: Math.pow, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  min: Math.min, max: Math.max, id: (x) => x, lt: (a, b) => a < b, gt: (a, b) => a > b, '=': (a, b) => a === b,
  'round-decimals': (n, p) => Math.round(n * 10 ** p) / 10 ** p, 'list.new': (...a) => a, 'list.at': (l, i) => l?.[i],
};
function parse(src) {
  const t = String(src).match(/\(|\)|[^\s()]+/g) || []; let i = 0;
  const read = () => { const x = t[i++]; if (x !== '(') return x; const l = []; while (i < t.length && t[i] !== ')') l.push(read()); i++; return l; };
  return t.length ? read() : undefined;
}
function run(n, env) {
  if (Array.isArray(n)) {
    const [h, ...a] = n;
    if (h === 'if') return run(a[0], env) ? run(a[1], env) : run(a[2], env);
    return FNS[h]?.(...a.map((x) => run(x, env)));
  }
  if (n == null) return undefined;
  if (/^-?\d+(\.\d+)?$/.test(n)) return Number(n);
  const s = n.replace(/^"|"$/g, '');
  return s in env ? env[s] : s;
}
export function evalLisp(src, env = {}) {
  if (src == null || src === '') return undefined;
  try { return run(parse(src), env); } catch { return undefined; }
}
