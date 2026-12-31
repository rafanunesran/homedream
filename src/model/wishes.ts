/**
 * Resposta a cada pedido da caixa de desejos, pelo id do pedido.
 * `types`: os itens criados, 3 para cada objeto pedido, no catálogo (src/model/catalog/desejos.ts). `note`: quando não deu para criar, o motivo.
 * Pedido que não está aqui ainda espera na fila.
 */
export interface Answer { types: string[]; note?: string }
export const ANSWERS: Record<string, Answer> = {
  my9kak4kb8eb55: { types: ['fonteMesaPedras', 'fonteMesaBambu', 'fonteMesaArdosia'] }, // fonte de mesa com pedras
  mybx9eugf147b8: { types: ['sofaCamaAuxiliar', 'sofaCamaEstica', 'sofaCamaFutonAberto'] }, // sofá cama de solteiro
  mybxa73fc4bc70: { types: ['instrumentosBanda', 'instrumentosSamba', 'instrumentosClassicos'] }, // instrumentos em suportes de parede
  mybxajo3e2f80b: { types: ['bicicletarioU', 'bicicletarioEncaixe', 'bicicletarioCoberto', 'bikeParedePrateleira', 'bikeParedeEmPe', 'bikeParedeDupla'] }, // bicicletário e bicicleta em suporte de parede
};
