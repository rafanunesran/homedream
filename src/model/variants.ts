/**
 * Variantes: itens do mesmo tipo, que podem tomar o lugar um do outro na planta.
 * O tipo sai do começo do nome no catálogo, então um item novo entra sozinho na família certa.
 */
import type { Floor, Item, Opening, OpeningKind } from './types';
import { fitStair } from './stairwell';
import { CATALOG, itemDef, OPENINGS, type CatalogItem, type Group } from './catalog';
import { clearance, turn } from './arrange';
import { newItem } from './templates';
import { STYLES, styleKey, styleOf } from './openings';

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Nome da família, começo do nome dos itens (sem acento) e, quando a palavra é ambígua, os ambientes em que vale. A primeira que servir ganha. */
const FAMILIES: [string, RegExp, Group[]?][] = [
  // Nomes que começam como os de outra família vêm antes.
  // Impressão 3D
  ['Impressoras 3D', /^(impressora 3d|estante com 6 impressoras|movel com impressora|bancada de impressao|scanner 3d|caneta 3d)/], ['Filamentos e resinas', /^(rolos? de filamento|estante de filamentos|suporte de filamentos|secador de filamento|caixas hermeticas|garrafas de resina|recicladora de filamento|cesto de sobras)/], ['Acessórios de impressão 3D', /^(lavadora e cura|kit de (ferramentas de impressao|bicos)|placas de impressao|cabine (termica|de pintura))/],
  ['Vasos impressos', /^vaso impresso/], ['Luminárias impressas', /^(luminaria impressa|pendente impresso)/], ['Brinquedos impressos', /^(dragao|polvo|dinossauro|barquinho|foguete|castelo|xadrez|brinquedo|miniaturas|robo|carrinho) impress/], ['Enfeites impressos', /^(escultura|gato|busto|cacto|torre|maquete|nome|quadro|relogio|paineis) impress/],
  ['Úteis impressos', /^(suporte|porta-\S+|organizador|ganchos|aparador de livros|prateleira|caixa|gaveteiro) impress/],
  // Escritório
  ['Mesas de reunião', /^mesa de reuniao/], ['Balcões de recepção', /^balcao de recepcao/], ['Quadros de trabalho', /^(quadro (branco|de cortica|de planejamento)|cavalete com bloco)/], ['Cadeiras de escritório', /^cadeira (de visita|ergonomica)/], ['Arquivos e pastas', /^(arquivo horizontal|gaveteiro com rodizios|armario de (escritorio|pastas)|estante de pastas|armario guarda-volumes|cofre|carrinho de escritorio)/],
  ['Coisas de mesa de escritório', /^(organizador de mesa|bandejas de documentos|telefone de mesa|triturador)/], ['Divisórias de escritório', /^(divisoria de escritorio|cabine acustica)/],
  // Arte e ateliê
  ['Cavaletes', /^cavalete (de (pintura|estudio|mesa))/], ['Telas e secagem', /^(telas em branco|estante (para guardar telas|de secagem))/], ['Tintas e pincéis', /^(carrinho de tintas|pote de pinceis|paleta de|caixa de tintas|prateleira de tinta)/], ['Mesas de desenho e ateliê', /^(mesa (de (desenho|luz|atelie|arte)|mapoteca)|mapoteca|bancada de ourives)/], ['Modelos de desenho', /^(boneco articulado|formas de gesso|tablado para modelo)/],
  ['Cerâmica', /^(torno de (ceramica|mesa)|forno de ceramica|estante com pecas de ceramica|blocos de argila|potes de esmalte)/], ['Máquinas de costura', /^(maquina de costura|mesa com maquina de costura)/], ['Costura', /^(manequim de costura|mesa de corte|estante de rolos|painel de linhas|gaveteiro de aviamentos)/], ['Tear e lã', /^(tear|roca|estante de novelos|cesto de novelos)/], ['Impressão artística', /^(prensa de gravura|mesa de serigrafia)/],
  ['Estúdio de foto', /^(fundo infinito|luz de estudio|camera fotografica)/], ['Bancos de trabalho', /^banqueta (giratoria de atelie|de oficina)/],
  // Oficina
  ['Bancadas de trabalho', /^bancada (de (marceneiro|oficina|cavaletes|eletronica|ferramentas)|dobravel de parede)/], ['Máquinas de marcenaria', /^(serra (circular|de fita|de esquadria|tico)|torno para madeira|plaina|lixadeira|coletor de po)/], ['Máquinas digitais', /^(fresadora|cortadora a laser|impressora 3d)/], ['Máquinas para metal', /^(furadeira de coluna|torno mecanico|esmeril|morsa|bigorna|forja|maquina de solda|mascara de solda|prensa hidraulica|serra policorte)/],
  ['Guardar ferramentas', /^(painel de (ferramentas|caixinhas)|armario de (ferramentas|aco)|gaveteiro de parafusos|(caixa|torre de caixas|carrinho) de ferramentas|furadeira sem fio|suporte de grampos|estante de latas|kit de protecao)/], ['Madeiras e chapas', /^(suporte de madeiras|carrinho de chapas)/], ['Pneus', /^(suporte de pneus|pneus)/],
  ['Mecânica', /^(elevador de carros|macaco|par de cavaletes|guincho|esteira de mecanico|tambor de oleo|lavadora de pecas|suporte de conserto|carregador de bateria)/],

  ['Secadores de toalha', /^(secador de toalhas|toalheiro termico)/],
  ['Luzes decorativas', /^(luz decorativa|letreiro neon|placa luminosa)/], ['Luzes de jardim', /^(tocha de jardim|luz de degrau|lanterna japonesa|varal de luzes)/],
  ['Penicos e tapetes higiênicos', /^(penico|tapete higienico|lixeira de dejetos)/], ['Caixas de areia', /^caixa de areia/, ['Serviço', 'Pet']], ['Bebedouros para pet', /^bebedouro/, ['Pet']], ['Comedouros', /^(comedouro|porta-racao)/],
  ['Camas para pet', /^(cama para pet|caminha de janela)/], ['Casinhas e canis', /^(casinha (de cachorro|para gato)|casa para coelho|canil|galinheiro)/], ['Arranhadores', /^(arranhador|prateleiras para gato)/], ['Brinquedos para pet', /^(tunel de brincar|roda de exercicio para gato|caixa de brinquedos do pet|salto de agility)/],
  ['Gaiolas e viveiros', /^(gaiola|viveiro|poleiro)/], ['Aquários e terrários', /^(aquario|terrario para reptil)/], ['Segurança do pet', /^(cercado para|portao de seguranca para pet|caixa de transporte|ganchos para guias)/], ['Subir no sofá', /^(escadinha para pet|rampa para pet)/], ['Banho do pet', /^(banho e tosa|banheira de banho para pet)/],
  ['Fontes de mesa', /^fonte de mesa/], ['Bicicletários', /^bicicletario/], ['Bicicletas na parede', /^bicicletas? na parede/], ['Fontes e lagos', /^(espelho d.agua|ponte de jardim)/], ['Móveis para TV', /^painel ripado com tv/], ['Mesas de centro e laterais', /^mesa de apoio/], ['Mesas de trabalho', /^mesa de trabalho/], ['Mesas de jogo', /^(mesa de xadrez|fliperama|jukebox|videogame)/],
  ['Acessórios de banho', /^(cadeira|banco|assento dobravel) de banho|^barra de apoio/], ['Toalheiros', /^(escada para toalhas|ganchos)/], ['Quadros de energia', /^(quadro de energia|quadro com disjuntores|medidor de energia)/], ['Energia solar e reserva', /^(bateria de energia|inversor|nobreak|gerador|placas solares)/],
  ['Brinquedos de quintal', /^(parede de escalada|casa na arvore|amarelinha|barras de exercicio|casinha de madeira)/], ['Ferro de passar', /^(passadeira a vapor|tabua de passar|ferro)/], ['Bichos do jardim', /^(bebedouro de passaros|casinha de cachorro|galinheiro)/],
  ['Cortinas de ar e exaustores', /^(cortina de ar|exaustor)/], ['Áreas de banho', /^(area de banho|painel de ducha)/],
  ['Pontos de água, esgoto e gás', /^ponto de (agua|esgoto|gas)/, ['Elétrica']], ['Tomadas e pontos', /^(tomada|ponto d)/, ['Elétrica']], ['Interruptores', /^(interruptor|dimmer)/],
  ['Câmeras', /^camera/, ['Elétrica']], ['Sensores', /^(sensor|detector|rele )/], ['Campainhas e porteiros', /^(campainha|botao da campainha|video porteiro|interfone)/], ['Redes', /^(roteador|wi-fi|rack de rede)/],

  ['Vasos sanitários', /^(vaso|mictorio|bide)/, ['Banheiro']], ['Lavatórios', /^(lavatorio|cuba|gabinete|pia|bancada)/, ['Banheiro']], ['Banheiras', /^(banheira|ofuro)/],
  ['Boxes', /^(box|cortina de box)/], ['Chuveiros', /^(chuveiro|ducha(?! higienica)|coluna de banho)/], ['Toalheiros', /^(toalheiro|argola|porta-toalha)/],

  ['Lareiras', /^(lareira|salamandra)/], ['Cristaleiras', /^cristaleira/], ['Móveis para TV', /^(rack|painel com tv|painel para tv|estante para tv|home)/], ['TVs', /^(tv|televisao|projetor)\b/],
  ['Estantes', /^(estante|biblioteca|prateleiras com livros)/], ['Prateleiras', /^(prateleira|nicho)/], ['Aparadores e buffets', /^(aparador|buffet)/], ['Bares e adegas', /^(adega de madeira|bar|carrinho de bar)\b/],
  ['Sofás', /^(sofa|namoradeira|recamier|chaise)/], ['Redes e balanços', /^(rede|cadeira suspensa|balanco de varanda|espreguicadeira)/], ['Poltronas e pufes', /^(poltrona|cadeira de balanco|pufe|puff)/],
  ['Cadeiras de escritório', /^cadeira (de escritorio|gamer)/], ['Banquetas', /^(banqueta|banquinho)/], ['Cadeiras', /^cadeira/], ['Bancos', /^banco (?!de banho)/],
  ['Mesas de centro e laterais', /^mesas? (de centro|lateral|de canto)/], ['Criados-mudos', /^(criado|mes(a|inha) de cabeceira)/], ['Mesas de trabalho', /^(escrivaninha|mesa gamer|mesa de escritorio|mesa de estudo)/],
  ['Mesas de jogo', /^mesa de (sinuca|pebolim|pingue|bilhar|jogo|poquer|carteado)/], ['Fogueiras', /^(fogueira|mesa de fogo)/], ['Mesas de jardim', /^(mesa (de jardim|de piquenique|com guarda-sol)|conjunto de varanda)/],
  ['Mesas de jantar', /^(mesa(?! (com maquina|infantil|dobravel de parede))|canto alemao)/],

  ['Berços', /^(berco|moises)/], ['Camas', /^(cama(?! (para pet|elastica|de gato|de cachorro))|bicama|beliche|treliche)/], ['Guarda-roupas', /^(guarda-roupa|closet|modulo de closet|arara(?!-azul))/],
  ['Cômodas e gaveteiros', /^(comoda|gaveteiro|arquivo|bau)\b/], ['Penteadeiras', /^penteadeira/], ['Espelhos', /^(espelho(?! sol)|espelheira)/],

  ['Geladeiras e freezers', /^(geladeira|refrigerador|frigobar|freezer|cervejeira|adega)/], ['Churrasqueiras e fornos externos', /^(churrasqueira|area gourmet|forno de pizza|forno a lenha)/],
  ['Fogões', /^fogao/], ['Fornos', /^(forno|micro-ondas|torre de fornos)/], ['Coifas', /^(coifa|depurador)/], ['Lava-louças', /^lava-(loucas|copos)/], ['Cafeteiras', /^(cafeteira|maquina de cafe|prensa francesa|coador)/], ['Moedores de café', /^moedor/], ['Cantos do café', /^(cantinho do cafe|carrinho de cafe|garrafa termica|prateleira com xicaras)/],
  ['Aparelhos de bancada', /^(panela (de pressao|eletrica)|maquina de (waffle|pao)|robo de cozinha|aparelho de fondue|liquidificador|batedeira|torradeira|sanduicheira|fritadeira|chaleira|processador|espremedor)/], ['Água', /^(purificador|filtro de|bebedouro)/, ['Cozinha']], ['Ilhas', /^ilha/], ['Armários aéreos', /^armario aereo/], ['Bancadas', /^(bancada(?! de ferramentas)|pia|balcao|cooktop)/, ['Cozinha']],
  ['Armários altos', /^(paneleiro|despensa|armario)/],

  ['Lavadoras e secadoras', /^(maquina de lavar|lava e seca|lavadora|secadora|torre lava|tanquinho)/], ['Tanques', /^tanque(?! de areia)/], ['Varais', /^varal(?! de luzes)/], ['Aquecedores de água', /^(aquecedor (de agua|solar)|boiler)/],
  ['Ar-condicionado', /^(ar-condicionado|climatizador)/], ['Ventiladores', /^(ventilador|circulador)/], ['Aspiradores', /^(aspirador|robo aspirador)/], ['Lixeiras', /^(gabinete com lixeira|lixeira|contentor)/], ['Caixas d’água', /^(caixa d.agua|cisterna)/],

  ['Quadros e enfeites de parede', /^(quadro(?! de energia)|trio de quadros|parede de quadros|espelho sol|mapa-mundi|pratos na parede|macrame|letreiro)/], ['Relógios', /^relogio/],
  ['Cortinas e persianas', /^(cortina|persiana)/], ['Tapetes', /^(tapete|passadeira|capacho)/], ['Abajures', /^(abajur|luminaria de (leitura|mesa))/], ['Luminárias de piso', /^luminaria/],
  ['Pendentes e lustres', /^(pendente|lustre)/], ['Luzes de teto', /^(plafon|spot|trilho|perfil de led|painel de led|fita de led)/], ['Arandelas', /^arandela/], ['Luzes de jardim', /^(poste|balizador|espeto de luz|refletor|totem)/],
  ['Vasos e flores', /^(vaso (de flores|decorativo|com capim)|orquidea|suculentas|arranjo|planta pendente)/], ['Plantas', /^(planta|costela|espada|palmeira de vaso|figueira|cacto|vaso grande|vaso com|samambaia|jiboia)/],
  ['Esculturas', /^(escultura|busto|globo|estatua)/], ['Velas', /^(vela|lanterna|castical)/], ['Livros', /^(pilha|fileira) de livros/], ['Pessoas', /^(pessoa|crianca|homem|mulher|bebe)/], ['Raças de cachorro', /^cachorro\b/], ['Raças de gato', /^gato\b/], ['Coelhos', /^coelho\b/], ['Hamsters', /^hamster/], ['Porquinhos-da-índia', /^porquinho/], ['Aves', /^(calopsita|periquito|papagaio|canario|arara-azul)/],
  ['Peixes', /^peixes?\b/], ['Tartarugas', /^tartaruga/], ['Lagartos', /^lagarto/], ['Galinhas', /^(galinha|galo)\b/],
  ['Instrumentos', /^(piano|teclado|violao|bateria|guitarra|instrumentos)/], ['Som', /^(caixa de som(?! de teto)|soundbar|vitrola)/],

  ['Escadas', /^escada (?!dobravel|de piscina|de entrada)/], ['Rampas e degraus', /^(rampa|degrau|escada de entrada)/], ['Elevadores', /^(elevador|plataforma elevatoria)/], ['Vigas', /^(viga|trelica)/], ['Colunas e pilares', /^(coluna|pilar)/, ['Estrutura']],
  ['Guarda-corpos', /^(guarda-corpo|balaustrada|corrimao|meia-parede|mureta)/], ['Divisórias', /^(divisoria|biombo|parede|painel ripado)/], ['Portais', /^(portico|portal)/], ['Coberturas', /^(marquise|toldo|cobertura)/], ['Tablados', /^(tablado|piso de mezanino)/],
  ['Formas livres', /(livre|livres)$|^(tubo deitado|cupula)/],

  ['Carros', /^(carro|picape|van|trailer)( |$)(?!eletrico)/, ['Externo']], ['Motos e bicicletas', /^(moto|bicicleta|patinete)( |$)/, ['Externo']], ['Árvores', /^(arvore(?! de natal)|ipe|pinheiro|palmeira|coqueiro|cipreste|bananeira|touceira)/],
  ['Arbustos', /^(arbusto|agave|cerca viva|buxinho|hortensia|roseira)/], ['Canteiros e hortas', /^(canteiro|jardineira|horta)/], ['Piscinas', /^piscina/], ['Fontes e lagos', /^(fonte|lago|cascata|poco decorativo)/],
  ['Pisos externos', /^(caminho de|deck|gramado)/], ['Guarda-sóis', /^(guarda-sol|ombrelone)/], ['Pergolados e tendas', /^(pergolado|gazebo|quiosque|tenda|caramanchao)/], ['Construções de jardim', /^(garagem|deposito|estufa|edicula)/],
  ['Brinquedos de quintal', /^(balanco|playground|escorregador|gangorra|cama elastica|tanque de areia)/], ['Cercas e muros', /^(cerca|grade|muro)/],

  // Miudezas que têm com o que trocar.
  ['Sapateiras', /^sapateira/], ['Cabideiros', /^(cabideiro|hall com cabideiro)/], ['Brinquedos', /^(cabana infantil|cavalinho|urso|lousa cavalete|casa de bonecas|organizador de brinquedos)/], ['Bebê', /^(mobile|cadeirinha|trocador)/], ['Computadores', /^(computador|notebook|impressora|tela inteligente)/],
  ['Fruteiras', /^fruteira/], ['Panelas e utensílios', /^(panelas|suporte de panelas|barra com utensilios|porta-facas|tabuas de corte|escorredor|potes|porta-temperos|jogo de jantar|boleira|porta-vinhos)/], ['Bebidas e gelo', /^(chopeira|maquina de gelo)/], ['Carrinhos', /^carrinho (de cozinha|organizador|de limpeza|de ferramentas)/],
  ['Papel, sabonete e secadores', /^(papeleira|porta papel|saboneteira|secador|kit de bancada|escova sanitaria)/], ['Cestos', /^(cestos?|separador de roupas)\b/], ['Lavanderias prontas', /^lavanderia/], ['Aquecedores de água', /^(aquecedor a gas|bomba de calor)/], ['Aquecedores de ambiente', /^(aquecedor|piso aquecido|braseiro)/],
  ['Umidade e pureza do ar', /^(umidificador|desumidificador|purificador de ar|difusor)/], ['Bombas e filtros de água', /^(bomba d.agua|pressurizador|filtro de agua central|cavalete com medidor)/], ['Ferramentas', /^(bancada de ferramentas|painel de ferramentas|compressor|kit de jardinagem|cortador de grama|carrinho de mao|trator)/],
  ['Cantos do pet', /^(cama para pet|comedouro|caixa de areia|arranhador|gaiola|banho e tosa)/], ['Plantas', /^(zamioculca|estrelitzia|bonsai|terrario|jardim (vertical|zen))/], ['Vasos e flores', /^trio de vasos/], ['Espelhos', /^trio de espelhos/], ['Natal', /^(arvore de natal|guirlanda|presepio|caixas de presente)/],
  ['Quadros e enfeites de parede', /^(tapecaria|cabeca de cervo|lousa decorativa|moldura boiserie|painel de (papel|gesso|madeira))/], ['Esculturas', /^(buda|elefante|ampulheta|miniatura|aviao|anoes|espantalho)/], ['Almofadas e mantas', /^(almofadas|manta)/], ['Instrumentos', /^(harpa|saxofone)/],
  ['Dutos e tubos', /^(shaft|tubulacao|duto|chamine)/], ['Coberturas', /^(claraboia|domo)/], ['Alarmes', /^(central de alarme|sirene|botao de panico|luz de emergencia)/], ['Controles de parede', /^(painel de automacao|termostato|controle de ventilador|minuteria)/], ['Raios e aterramento', /^(haste|protetor contra|para-raios)/],
  ['Carros', /^(carro eletrico|motorhome|quadriciclo)/], ['Barcos', /^(barco|caiaque)/], ['Árvores', /^(jabuticabeira|salgueiro|flamboyant|mandacaru|primavera)/], ['Canteiros e hortas', /^(floreira|vaso vietnamita)/], ['Churrasqueiras e fornos externos', /^(parrilla|defumador)/], ['Esportes', /^(cesta de basquete|trave|miniquadra)/],
];

const family = (c: CatalogItem) => { const n = plain(c.name); return FAMILIES.find(([, r, groups]) => r.test(n) && (!groups || groups.includes(c.group as Group)))?.[0]; };
const byFamily = new Map<string, CatalogItem[]>(), familyOf = new Map<string, string>();
for (const c of CATALOG) {
  const f = family(c);
  if (!f) continue;
  familyOf.set(c.type, f);
  byFamily.set(f, [...(byFamily.get(f) ?? []), c]);
}

/** Itens do mesmo tipo, na ordem do catálogo e com o atual entre eles. Nada quando ele é o único do tipo. */
export function variantsOf(i: Pick<Item, 'type' | 'mod' | 'asset'>): { name: string; list: CatalogItem[] } | null {
  const name = i.mod || i.asset ? undefined : familyOf.get(i.type), list = name && byFamily.get(name)!;
  return list && list.length > 1 ? { name: name!, list } : null;
}

/** O móvel já trocado por outro do mesmo tipo: fica no lugar, encostado na parede e com a cor que a pessoa escolheu. */
export function asVariant(floor: Floor, i: Item, type: string): Item {
  const was = itemDef(i.type), def = itemDef(type), n = newItem(type, 0, 0);
  fitStair(n, floor);
  // Quem fica de costas para a parede mantém o fundo no lugar; os outros mantêm o centro.
  const by = { x: 0, y: was.wall || def.wall ? (n.d - i.d) / 2 : 0 };
  // Um modelo mais largo não atravessa a parede do lado: ele anda para onde há espaço.
  const grow = (n.w - i.w) / 2;
  if (grow > 0) {
    const free = clearance(floor, i), l = free.esquerda.d, r = free.direita.d;
    if (grow * 2 > l + r) by.x = (r - l) / 2;
    else if (grow > l) by.x = grow - l;
    else if (grow > r) by.x = r - grow;
  }
  const to = turn(by, i.rot);
  return {
    ...i, type, x: i.x + to.x, y: i.y + to.y, w: n.w, d: n.d, h: n.h, elev: Math.max(0, n.elev + i.elev - (was.elev ?? 0)),
    color: i.color === was.color ? n.color : i.color, tint: undefined, img: undefined, tilt: undefined, open: undefined,
  };
}

export interface OpeningVariant { kind: OpeningKind; style?: string; name: string }
const BASIC = (Object.keys(OPENINGS) as OpeningKind[]).map((kind): OpeningVariant => ({ kind, name: OPENINGS[kind].name }));
const STYLED = STYLES.map((s) => ({ kind: s.kind, style: styleKey(s), name: s.name, group: s.group }));
const LIKE: Partial<Record<OpeningKind, OpeningKind[]>> = { vao: ['vao', 'arco'], arco: ['vao', 'arco'], correr: ['correr', 'celeiro'], celeiro: ['correr', 'celeiro'], fixa: ['fixa', 'redonda'], redonda: ['fixa', 'redonda'] };
const KIND_NAMES: Record<OpeningKind, string> = { porta: 'Portas de abrir', portaDupla: 'Portas duplas', correr: 'Portas de correr', garagem: 'Portões de garagem', vao: 'Vãos abertos', arco: 'Vãos abertos', celeiro: 'Portas de correr', sanfonada: 'Portas dobráveis', janela: 'Janelas', basculante: 'Janelas pequenas', veneziana: 'Janelas venezianas', fixa: 'Janelas fixas', redonda: 'Janelas fixas' };
/** Portas, janelas ou painéis de cobogó do mesmo tipo que esta abertura. */
export function openingVariants(o: Pick<Opening, 'kind' | 'style'>): { name: string; list: OpeningVariant[] } | null {
  const cobogo = styleOf(o)?.group === 'Cobogó', kinds = LIKE[o.kind] ?? [o.kind];
  const list = cobogo ? STYLED.filter((s) => s.group === 'Cobogó') : [...BASIC, ...STYLED.filter((s) => s.group !== 'Cobogó')].filter((s) => kinds.includes(s.kind));
  return list.length > 1 ? { name: cobogo ? 'Painéis de cobogó' : KIND_NAMES[o.kind], list } : null;
}
/** O que muda numa abertura ao trocar de modelo. A medida fica; de porta para janela vale a do modelo novo. */
export function openingAs(o: Opening, kind: OpeningKind, style?: string): Partial<Opening> {
  const next = styleOf({ style }), def = next ?? OPENINGS[kind];
  return { kind: next?.kind ?? kind, style, color: undefined, open: undefined, ...(def.sill > 0 !== o.sill > 0 ? { sill: def.sill, height: def.height, width: def.width } : {}) };
}
