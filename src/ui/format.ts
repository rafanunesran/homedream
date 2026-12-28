const nf = (n: number, d: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
let feet = false;
/** Unidade usada em toda a tela. O projeto guarda sempre centímetros. */
export const setUnits = (u: 'm' | 'ft') => { feet = u === 'ft'; };
export const isFeet = () => feet;
export function meters(cm: number) {
  if (!feet) return `${nf(cm / 100, 2)} m`;
  const inch = Math.round(cm / 2.54);
  return `${Math.floor(inch / 12)}′ ${inch % 12}″`;
}
export const sqm = (cm2: number) => (feet ? `${nf(cm2 / 929.0304, 0)} pés²` : `${nf(cm2 / 10000, 1)} m²`);
export const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Resolve contas simples digitadas nos campos, como 3,5+0,15 ou (400-30)/2. Devolve NaN se não entender. */
export function calc(text: string): number {
  const s = text.replace(/\s/g, '').replace(/,/g, '.').replace(/[x×]/gi, '*').replace(/÷/g, '/');
  let i = 0;
  const atom = (): number => {
    if (s[i] === '-') { i++; return -atom(); }
    if (s[i] === '(') { i++; const v = sum(); if (s[i++] !== ')') return NaN; return v; }
    const m = /^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));
    if (!m) return NaN;
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const term = () => { let v = atom(); while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * atom() : v / atom(); return v; };
  const sum = () => { let v = term(); while (s[i] === '+' || s[i] === '-') v = s[i++] === '+' ? v + term() : v - term(); return v; };
  const v = sum();
  return i === s.length && Number.isFinite(v) ? v : NaN;
}
