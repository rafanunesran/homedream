/**
 * Aplica o que estava sendo digitado antes de um toque na planta ou no 3D.
 * Nesses lugares o toque não tira o foco do campo sozinho, e o valor se perderia.
 */
export const settle = () => { const a = document.activeElement; if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) a.blur(); };
