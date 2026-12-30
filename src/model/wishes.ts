/**
 * Resposta a cada pedido da caixa de desejos, pelo id do pedido.
 * `types`: os 3 itens criados no catálogo (src/model/catalog/desejos.ts). `note`: quando não deu para criar, o motivo.
 * Pedido que não está aqui ainda espera na fila.
 */
export interface Answer { types: string[]; note?: string }
export const ANSWERS: Record<string, Answer> = {
  my9kak4kb8eb55: { types: ['fonteMesaPedras', 'fonteMesaBambu', 'fonteMesaArdosia'] }, // fonte de mesa com pedras
};
