const nf = (n: number, d: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const meters = (cm: number) => `${nf(cm / 100, 2)} m`;
export const sqm = (cm2: number) => `${nf(cm2 / 10000, 1)} m²`;
