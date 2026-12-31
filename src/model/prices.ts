/**
 * Preços de partida da estimativa, em reais, com material e mão de obra, padrão médio, em São Paulo.
 * Serviços de obra seguem as fontes em SOURCES. Móveis, eletros e enfeites são valores aproximados de mercado,
 * escolhidos à mão, sem pesquisa loja por loja. Tudo pode ser trocado na tela.
 */
import type { AreaKind, FloorMaterial, LineKind, ModKind, OpeningKind, SoffitKind, WallMaterial } from './types';

export const PRICES_DATE = 'dezembro de 2026';
export const SOURCES = [
  { name: 'Custo médio do m² por estado (dados do IBGE, SINAPI, de novembro de 2026, reunidos pela Cursivo)', url: 'https://cursivo.com.br/blog/dados/custo-do-m2' },
  { name: 'CUB de São Paulo (SindusCon-SP, novembro de 2026)', url: 'https://sindusconsp.com.br/cub-da-construcao-paulista-sobe-008-em-novembro/' },
  { name: 'Preço de serviços por m² (Lar Pontual, outubro de 2026)', url: 'https://larpontual.com.br/portal/custo-de-reforma-por-m2' },
  { name: 'Custo da casa por padrão (Lar Pontual, 2026)', url: 'https://larpontual.com.br/portal/quanto-custa-construir-casa' },
  { name: 'Faixas de preço de eletros (Catraca Livre, 2026)', url: 'https://catracalivre.com.br/noticias/quanto-custa-trocar-todos-os-eletrodomesticos-da-casa/' },
];

/** Custo médio do m² construído em cada estado (SINAPI, novembro de 2026, com desoneração da folha). */
export const STATES: Record<string, { name: string; m2: number }> = {
  AC: { name: 'Acre', m2: 2352.61 }, AL: { name: 'Alagoas', m2: 1850.6 }, AP: { name: 'Amapá', m2: 2040.46 }, AM: { name: 'Amazonas', m2: 2006.9 }, BA: { name: 'Bahia', m2: 1885.78 },
  CE: { name: 'Ceará', m2: 1893.3 }, DF: { name: 'Distrito Federal', m2: 2067.62 }, ES: { name: 'Espírito Santo', m2: 1814.62 }, GO: { name: 'Goiás', m2: 2026.57 }, MA: { name: 'Maranhão', m2: 1988.98 },
  MT: { name: 'Mato Grosso', m2: 2152.05 }, MS: { name: 'Mato Grosso do Sul', m2: 1965.93 }, MG: { name: 'Minas Gerais', m2: 1868.82 }, PA: { name: 'Pará', m2: 2048.45 }, PB: { name: 'Paraíba', m2: 1930.53 },
  PR: { name: 'Paraná', m2: 2168.16 }, PE: { name: 'Pernambuco', m2: 1799.71 }, PI: { name: 'Piauí', m2: 1880.32 }, RJ: { name: 'Rio de Janeiro', m2: 2178.79 }, RN: { name: 'Rio Grande do Norte', m2: 1899.53 },
  RS: { name: 'Rio Grande do Sul', m2: 1994.48 }, RO: { name: 'Rondônia', m2: 2211.39 }, RR: { name: 'Roraima', m2: 2205.59 }, SC: { name: 'Santa Catarina', m2: 2266.96 }, SP: { name: 'São Paulo', m2: 2101.3 },
  SE: { name: 'Sergipe', m2: 1784.85 }, TO: { name: 'Tocantins', m2: 2099.14 },
};

/** Quanto cada padrão de acabamento muda o preço: na parte bruta, no acabamento e nos móveis. */
export const LEVELS = {
  simples: { name: 'Simples', bruto: 0.9, fino: 0.7, item: 0.55 },
  medio: { name: 'Médio', bruto: 1, fino: 1, item: 1 },
  alto: { name: 'Alto', bruto: 1.2, fino: 1.9, item: 2.2 },
} as const;
export type Level = keyof typeof LEVELS;

export const FLOOR_PRICE: Record<FloorMaterial, number> = {
  madeira: 160, madeiraEscura: 160, porcelanato: 190, ladrilho: 140, cimento: 110, marmore: 650, carpete: 110, grama: 28, espinha: 290, hexagonal: 210, granito: 420, pedra: 230, deck: 420, areia: 45, tijolo: 170, xadrez: 160,
};
export const WALL_PRICE: Record<WallMaterial, number> = { tijolo: 170, azulejo: 160, ripado: 380, listras: 90, pedra: 260, cimento: 110 };
export const SOFFIT_PRICE: Record<SoffitKind, number> = { rebaixado: 110, sanca: 150, invertida: 165, vigas: 260, inclinado: 130 };
/** Por m². */
export const AREA_PRICE: Partial<Record<AreaKind, number>> = { grama: 28, deck: 420, pedra: 190, cimento: 95, areia: 45, agua: 2600, terra: 40, laje: 320 };
/** Por metro; o muro vale para 2 m de altura. */
export const LINE_PRICE: Partial<Record<LineKind, number>> = { cerca: 180, guardaCorpo: 520, muro: 400, cercaViva: 90 };
/** Portas e janelas instaladas, por m² de vão. */
export const OPENING_PRICE: Partial<Record<OpeningKind, number>> = { porta: 650, portaDupla: 900, correr: 950, garagem: 750, celeiro: 900, sanfonada: 500, janela: 850, basculante: 900, veneziana: 950, fixa: 800, redonda: 1400 };

const table = (s: string) => Object.fromEntries(s.trim().split(/\s+/).map((k) => { const i = k.lastIndexOf(':'); return [k.slice(0, i), Number(k.slice(i + 1))]; })) as Record<string, number>;

/** Modelos que fogem do preço comum do tipo deles: por quanto multiplicar. */
export const STYLE_FACTOR = table(`
almofadada:1.4 ripada:1.5 vidro:1.3 francesa:1.5 serralheria:1.8 cortaFogo:1.4 acustica:2.6 invisivel:1.8 holandesa:1.5 pivotante:2.2 pivotanteVidro:2.2 emArco:1.9 ogivalPorta:2 duplaArco:1.7 embutida:2 grade:1.2
japonesa:.9 camarao:2.2 camaraoDupla:2 garagemVidro:1.8 portinhola:.7 chevron:1.9 ferragens:1.8 zigueReto:1.6 muxarabi:2.4 palhinha:1.7 blindada:5 pivotanteRipada:2.6 duplaFerro:1.8 duplaCapela:1.6 giratoria:5 emArcoVidro:2 mourisca:2.4
correrRipada:1.4 garagemTabuas:1.2 portaoRipado:1.3 espelhada:1.4 celeiroVidro:1.4
j:oscilobatente:1.6 j:camarao:1.8 j:persianaIntegrada:1.8 j:peleVidro:1.6 j:panoramica:1.4 j:pisoTeto:1.3 j:bay:2.2 j:bowSacada:2 j:vitral:2.4 j:oval:1.8 j:arcoJ:1.7 j:meiaLua:1.8 j:ogival:1.8 j:escotilha:2 j:colonial:1.4 j:industrial:1.3
j:vitralRedondo:2.8 j:vitralLosangos:2.4 j:muxarabiJ:2 j:cantoVidro:1.5 j:duplaAltura:1.6 j:mosaico:1.8 j:leque:1.8 j:mouriscaJ:2 j:briseVertical:1.6 j:solProtegida:1.4 j:bancoJanela:1.8 j:tijoloVidro:.9`);

/** Peças do telhado: `solar` é o preço de cada placa. */
export const ROOF_PRICE = table(`
claraboia:1900 solar:1400 aquecedor:5200 cupula:1300 janela:3200 exaustor:450 chamine:2400 caixa:1100 antena:350 lucarna:7500 claraboiaPiramide:2800 claraboiaAbrir:3200 claraboiaTubo:1600 claraboiaBrise:4200 claraboiaFaixa:4200 claraboiaDuasAguas:4500
janelaAberta:3200 janelaDupla:5800 telhaSolar:9500 tubosVacuo:5500 aquecedorPiscina:4200 turbinaEolica:9000 turbinaVertical:8000 chamineMetal:900 chamineDupla:3800 chamineBranca:2600 chaminePedra:3800 dutoCoifa:350 respiroEsgoto:60 exaustorMotor:1500 lanternim:3800
condensadora:0 arCentral:28000 caixaDupla:2200 tanqueInox:3200 antenaTv:250 antenaInternet:1500 torreRadio:3500 paraRaio:1800 estacaoTempo:900 passarela:2600 escadaTelhado:900 alcapao:900 linhaVida:1400 casaEscada:16000 telhadoVerde:1800 pergolado:6500 espreguicadeiras:1600
spa:18000 horta:900 mesaSol:1800 churrasqueira:5500 vasosTerraco:900 cataVento:350 bandeira:500 pinaculo:300 torreao:14000 casaPassaros:120 papaiNoel:1200`);
/** Do telhado, só estas peças são decoração. */
export const ROOF_DECOR = new Set('espreguicadeiras spa horta mesaSol vasosTerraco cataVento bandeira pinaculo casaPassaros papaiNoel'.split(' '));

/** Módulos de cozinha: preço do m² de frente e o que vem embutido. */
export const MOD_PRICE: Record<ModKind, [number, number]> = {
  porta: [1800, 0], gavetas: [2300, 0], pia: [1800, 900], cooktop: [1800, 1300], forno: [900, 3800], torre: [1700, 4500], geladeira: [0, 4200], lavaLoucas: [0, 3400], aberto: [1300, 0], canto: [2000, 0],
  aereo: [1700, 0], aereoVidro: [2200, 0], aereoAberto: [900, 0], micro: [1300, 800], coifa: [0, 1500], vao: [0, 0],
};

/** Pontos que a instalação elétrica e hidráulica da casa nova já inclui. Na reforma, cada um conta. */
export const POINTS = table(`
tomada:170 tomadaMedia:170 tomadaAlta:170 interruptor:170 interruptorDuplo:190 internet:180 pontoTV:170 quadroLuz:1300 arPonto:450 agua:280 aguaQuente:350 esgoto:300 gas:400 tomadaDupla:180 tomadaTripla:190 tomada20:200 tomada220:200 tomadaExterna:200
tomadaLavadora:320 interruptorTriplo:190 interruptorDuasTeclas:180 interruptorIntermediario:200 interruptorTomada:190 telefone:160 pontoHdmi:200 pontoSom:180 pontoFibra:180 pontoAntena:170 medidorEnergia:1200 caixaPassagem:90 aterramento:350 dps:300 quadroDisjuntores:1300 hidrometro:700`);

/** Itens do catálogo que são obra: ficam presos na casa. */
const OBRA = table(`
vaso:900 lavatorio:1300 box:1600 banheira:3800 chuveiro:450 bide:700 cuba:650 vasoSuspenso:2200 vasoCaixaAlta:1800 vasoAcessivel:1900 vasoInfantil:750 mictorio:700 duchaHigienica:180 bancadaCubaApoio:1900 lavatorioDuplo:2600 lavatorioSuspenso:450
lavatorioCanto:550 cubaPiso:2600 gabineteFlutuante:1900 gabineteClassico:2100 banheiraVitoriana:8500 banheiraOval:7500 banheiraCanto:6500 hidromassagem:8500 ofuro:7500 boxRetangular:1500 boxCurvo:2600 walkin:2300 duchaDupla:2200 duchaTeto:900
chuveiroEletrico:280 colunaBanho:1100 nichoBox:380 toalheiroTermico:900 secToalhaEscada:650 secToalhaPreto:950 secToalhaDourado:1500 secToalhaCurvo:850 secToalhaEstreito:900 secToalhaLargo:1200 secToalhaPrateleira:750 secToalhaPainel:1800 secToalhaBarras:1300 secToalhaGiratorio:550 secToalhaRadiador:2600 secToalhaArmario:1100 barraApoio:220 assentoDobravel:550 exaustorBanheiro:320 sauna:19000 vasoInteligente:8500 vasoMonobloco:1700 vasoPreto:3200 vasoTurco:500 cubaPedra:3200 cubaEsculpida:3400
cubaCobre:3500 gabineteRipado:2600 gabineteDuploGrande:5500 gabineteLavanderia:3200 banheiraPedra:14000 banheiraMadeira:9500 banheiraDupla:11000 banheiraChuveiro:5200 boxPreto:2600 boxPivotante:2400 boxAcessivel:3500 duchaCascata:1900 duchaDourada:1600 lavaPes:600 secadorMaos:700
pia:1800 piaDupla:3200 piaFazenda:4200 calhaUmida:4500 torneiraGourmet:650 fogaoLenha:4500 fornoLenhaCozinha:5500
tomadaUsb:230 tomadaBancada:550 tomadaPiso:380 interruptorSmart:320 dimmer:260 sensorPresenca:220 fotocelula:150 campainha:120 sineta:140 videoPorteiro:900 interfone:420 fechaduraDigital:1200 cameraSeguranca:550 cameraDome:500 centralAlarme:900 sirene:180
sensorAbertura:120 detectorFumaca:200 detectorGas:260 luzEmergencia:120 accessPoint:700 rackRede:900 somAmbiente:450 painelAutomacao:2800 termostato:650 carregadorCarro:6500 motorPortao:1600 inversorSolar:5500 placaSolar:5600 tomadaUsbC:260 tomadaSmart:260 tomadaTrifasica:320 tomadaBarbeador:260
interruptorCartao:320 interruptorCordao:120 interruptorVentilador:220 interruptorPersiana:240 minuteria:200 botaoPanico:200 sensorAgua:180 sensorTemperatura:180 valvulaGas:550 paraRaios:2800 antenaParabolica:350 bateriaSolar:28000 spot:110 fitaLed:180 perfilLed:420 painelLed:180 spotDuplo:220
arandelaExterna:260 refletor:220 balizador:160 balizadorPiso:240 spotTrilhoMagnetico:900 spotEmbutidoTriplo:320 arCassete:9500 pisoAquecido:1800 cortinaAr:1800
coluna:900 escada:6500 escadaL:8000 escadaU:8500 escadaCaracol:6500 rampa:1500 viga:850 pilar:1000 claraboia:1500 escadaFlutuante:14000 escadaLFlutuante:16500 escadaCorrimao:8500 escadaVidro:15000 escadaMetalica:11000 escadaLeque:9500 escadaSotao:2200 escadaMarinheiro:1500 escadaEntrada:1500 degrau:220
rampaAcessivel:4500 elevador:85000 plataforma:38000 guardaCorpoVidro:2200 guardaCorpoFerro:1100 guardaCorpoMadeira:1200 guardaCorpoCabo:1800 balaustrada:1300 corrimaoParede:450 meiaParede:420 divisoriaVidro:3200 divisoriaRipada:2600 divisoriaCobogo:2400 meiaCobogo:1100 nichoParede:450
paredeLivre:1350 paredeCurva:2200 paredeTijolo:1700 portico:3200 arcoPortal:2600 colunaGrega:2200 pilarMetalico:1400 pilarMadeira:1100 vigaConcreto:950 vigaMadeira:900 vigaMetalica:1400 trelica:2400 sanca:1400 lajeMezanino:3600 sacada:5500 marquise:1600 toldo:1900 coberturaVidro:3200
chamine:2400 shaft:700 tubulacao:350 dutoAr:900 tablado:1100 palcoRedondo:1400 abobada:5500 escadaCurva:22000 escadaCaracolQuadrada:7500 escadaSantosDumont:4200 escadaConcretoU:9500 escadaArmario:12000 escadaEstante:12000 escadaCabos:16000 escadaPiscinaEntrada:4500 rampaL:4200 rampaGaragem:4500
elevadorPanoramico:140000 monteCarga:32000 guardaCorpoOrganico:1600 guardaCorpoXis:1200 guardaCorpoRede:260 divisoriaDrywall:900 paredePedra:3000 paredeTaipa:3800 paredeTijoloVidro:2400 arcoTijolo:2800 colunaTijolo:1300 colunaPedra:1800 colunaTorcida:3500 pilarV:3200 pilarArvore:7500 mureta:650
vigaTronco:1200 tesouraMadeira:2400 mezaninoMetalico:13000 passarela:9500 coberturaPolicarbonato:1300 abobadaVidro:22000 nichoIluminado:900
piscina:38000 churrasqueira:3500 pergolado:6500 jacuzzi:18000 poste:650 cascata:1800 escadaPiscina:900 chuveirao:900 fonte:2500 lagoCarpas:6500 gazebo:12000 quiosque:18000 carport:14000 deposito:5500 estufa:6500 bancadaGourmet:14000 fornoPizza:4500 deckItem:2500 gramadoItem:250 caminhoPedras:550
piscinaRedonda:24000 piscinaRaia:62000 piscinaPrainha:72000 piscinaOrganica:68000 cercaMadeira:380 gradeFerro:900 muroItem:850 muroPedra:1600 caixaCorreio:220 numeroCasa:350 pocoAgua:3500 piscinaBorda:75000 piscinaL:68000 piscinaVidro:60000 ofuroExterno:14000 duchaBambu:1600 fonteParede:2200 espelhoAgua:5500
caramanchao:4500 quadraMini:9000 churrasqueiraParrilla:4500 ponteJardim:2800 portalJapones:4500 totemEntrada:5500
lareira:5500 lareiraTijolo:8500 lareiraPedra:11000 lareiraClassica:9500 lareiraModerna:8500 lareiraCanto:7500 lareiraSuspensa:14000 lareiraDupla:14000 lareiraFerro:6500 lareiraEstante:16000 lareiraGrelha:7500 lareiraPellet:12000 lareiraCentral:18000 lareiraParede:14000
tanque:550 aquecedor:1900 pontoCanadense:450 captacaoAr:1600 caixaCondensado:350 tanqueDuplo:850 tanqueInox:900 tanqueColuna:650 tanqueArmario:900 boiler:3200 aquecedorSolar:5200 gasDuplo:1400 caixaDagua:900 cisterna:1900 bombaAgua:550 aquecedorPassagem:2100 bombaCalor:9500 pressurizador:900
caixaAgua:900 caixaAguaTorre:9500 filtroEntrada:450
petCanil:4500
luzPlafonFino:120 luzCeu:900 luzSpotSobrepor:110 luzSpotTrio:260 luzPosteDuplo:950 luzPosteAntigo:1400 luzPosteSolar:650 luzDegrau:90
tanquePinceis:850
boiserie:900 painel3d:1100 papelParede:750`);

/** Itens que são decoração: móveis, eletros, luminárias, enfeites e jardim. */
const DECOR = table(`
toalheiro:140 espelhoBanho:320 cortinaBox:80 torreBanheiro:650 armarioEspelheira:480 espelhoRedondo:320 espelhoLed:650 prateleiraVidro:160 toalheiroPiso:280 secToalhaPiso:450 secToalhaDobravel:480 secToalhaCesto:650 argolaToalha:70 papeleira:70 escovaSanitaria:60 cestoRoupa:150 bancoBanho:260 tapeteBanheiro:70 dispenserToalha:90 saboneteira:60 balanca:120
carrinhoBanheiro:220 armarioToalhas:750 escadaToalhas:260 ganchosToalha:120 espelhoOrganico:850 espelhoTriplo:950 espelhoAumento:180 secadorCabelo:200 trocadorParede:900 pufeBanheiro:350 kitBancada:120 difusor:110 cadeiraBanhoRodas:550
bancada:1700 aereo:1300 fogao:1500 geladeira:3800 microondas:750 ilha:5500 banqueta:320 cooktop:2900 cantoBancada:2600 torre:6800 coifa:1500 lavaLoucas:3200 cristaleira:2400 gabineteGavetas:1700 balcaoCanto:1900 bancadaAmericana:3200 ilhaCooktop:7800 ilhaPia:7200 ilhaRedonda:6500 paneleiro:2400
despensa:2100 armarioLouca:3800 aereoVidro:1700 aereoCanto:1100 aereoBasculante:1100 prateleirasCozinha:420 barraUtensilios:160 cooktopInducao:2400 fogao6:2800 fogaoIndustrial:3500 fornoEmbutir:2800 coifaIlha:3200 coifaVidro:1800 depurador:550 geladeiraSide:9500 geladeiraFrench:11000 geladeiraInverse:5500
geladeiraRetro:5200 frigobar:1200 freezerVertical:3200 freezerHorizontal:2900 adegaClimatizada:2200 cervejeira:4500 lavaLoucasMesa:2300 purificador:750 filtroBarro:260 cafeteira:220 cafeExpresso:1200 liquidificador:180 batedeira:450 torradeira:160 airFryer:480 panelas:450 fruteiraMesa:90 fruteiraChao:220
escorredor:140 portaFacas:180 lixeiraCozinha:220 carrinhoCozinha:550 mesaDobravel:450 cantoAlemao:3200 banquetaEncosto:480 mesaBistro:650 mesaCopa:950 hortinha:90 galaoAgua:650 pendenteCozinha:280 tabuasCorte:120 lavaLoucasInox:4200 lavaLoucasEmbutida:5500 lavaLoucasSlim:3000 lavaLoucasAberta:3200
lavaLoucasGaveta:8500 lavaLoucasDuasGavetas:14000 lavaLoucasVisor:2600 lavaLoucasMini:1800 lavaLoucasRodizios:3800 lavaLoucasRetro:7500 lavaLoucasTorre:6500 lavaLoucasCuba:6500 lavaLoucasCapo:22000 lavaCopos:9000 cafeteiraItaliana:120 cafeteiraItalianaCor:220 prensaFrancesa:110 coadorPano:70 coadorSuporte:140
cafeteiraVidro:260 cafeteiraSifao:420 cafeteiraCapsula:550 cafeteiraCapsulaRedonda:650 cafeteiraAutomatica:4200 cafeExpressoProfissional:14000 cafeExpressoAlavanca:5500 cafeExpressoRetro:1400 cafeteiraEmbutir:14000 cafeteiraTermica:320 cafeteiraMoedor:900 cafeteiraDupla:650 cafeteiraBalcao:3500 cafeGelado:350 cafeEscritorio:12000
moedorEletrico:450 moedorManual:180 chaleiraBico:180 garrafaTermica:180 cantinhoCafe:1500 carrinhoCafe:650 prateleiraXicaras:180 fogaoRetro:7500 fogaoRange:18000 cooktopGas5:1100 cooktopDomino:2400 pipaChope:3200 maquinaGelo:1200 geladeiraExpositora:4800 freezerSorvete:4500 ilhaMesa:9500 ilhaCascata:14000
despensaPorta:4800 armarioCanto:3200 aereoEscorredor:1300 racksPanelas:450 panelaPressao:220 panelaEletrica:240 panelaPressaoEletrica:480 fornoEletrico:650 sanduicheira:150 waffleira:220 processador:450 espremedor:160 chaleiraEletrica:140 roboCozinha:4500 panificadora:650 pipoqueira:900 fondue:220
potesMantimentos:150 temperosGiratorio:140 adegaBancada:160 boleira:130 mesaPosta:350 rechaud:1400 lixeiraEmbutida:1100 mesaCozinhaRetro:1600
quadro:220 cortina:550 persiana:420 abajur:180 vasoFlor:120 tapeteRedondo:650 prateleira:140 ripado:1800 quadroTrio:380 galeriaQuadros:750 quadroGrande:550 espelhoSol:420 espelhoArco:850 relogioParede:140 relogioPedestal:3500 letreiroNeon:550 mapaMundi:350 pratosDecor:280 macrame:220 costelaAdao:220
espadaSaoJorge:90 palmeiraVaso:380 ficusLyrata:420 cacto:120 suculentas:70 plantaPendente:120 jardimVertical:2400 vasoAlto:320 vasoCapim:280 orquidea:120 almofadas:180 manta:160 livrosMesa:150 livrosFileira:300 velas:90 lanterna:120 escultura:350 busto:900 globo:180 portaRetratos:90 bandejaDecor:120 biombo:750
tapetePersa:2200 tapeteGeometrico:950 tapeteListrado:550 passadeira:420 capacho:80 cortinaLonga:1100 cortinaBlackout:750 cortinaRolo:420 persianaVertical:650 cortinaRomana:550 arvoreNatal:650 presentes:120 violao:900 bateria:3800 teclado:2200 vitrola:850 abajurCeramica:260 arranjoFlores:180 quadroPaisagem:380
quadroBotanico:320 quadroPreto:260 quadroApoiado:380 quadroNegro:220 espelhoGrande:950 espelhosTrio:420 espelhoJanela:650 relogioGrande:320 relogioCuco:950 painelMadeiraGeo:900 tapecaria:320 cabecaCervo:350 buda:180 esculturaMao:160 elefante:140 ampulheta:90 barcoVela:160 aviaoMiniatura:180
cestoManta:240 cestosParede:320 jiboia:110 zamioculca:140 strelitzia:380 fonteMesaPedras:190 fonteMesaBambu:240 fonteMesaArdosia:260 sofaCamaAuxiliar:2600 sofaCamaEstica:1900 sofaCamaFutonAberto:1700 instrumentosBanda:5200 instrumentosSamba:2300 instrumentosClassicos:4300 bicicletarioU:900 bicicletarioEncaixe:650 bicicletarioCoberto:4800 bikeParedePrateleira:380 bikeParedeEmPe:120 bikeParedeDupla:450 bonsai:220 terrario:160 jardimZen:110 arranjoSeco:260 vasosTrio:280 cortinaPraia:950 cortinaTrilho:1300 cortinaBambu:280 tapeteBoho:650 tapeteCouro:1100 tapeteInfantil:260 tapeteFolha:320 guirlanda:140 presepio:260 saxofone:4500 guitarra:2600 cavaletePintura:280
plafon:180 arandela:190 ventilador:380 roteador:350 nobreak:750 trilhoSpots:380 lustre:950 lustreCristal:1600 pendenteTriplo:480 pendenteGlobo:650 pendenteLinear:550 pendenteRattan:320 ventiladorColuna:260 ventiladorTetoLuz:550 arPortatil:2400 climatizador:650 aquecedorAmbiente:420 umidificador:180
caixaSomInteligente:450 telaAssistente:750 videogame:4200 lustreSputnik:850 lustreAnel:1200 lustreVelas:950 pendenteOrigami:320 pendenteSino:350 pendenteLampadas:480 pendenteTubo:220 pendenteNuvem:550 plafonQuadrado:380 plafonMadeira:320 arandelaDupla:220 arandelaArticulada:320 arandelaEspelho:280 luzPassos:320
ventiladorParede:260 ventiladorTetoRustico:1900 ventiladorTorre:380 arPisoTeto:8500 arJanela:1900 aquecedorHalogeno:220 purificadorAr:950 desumidificador:850 letreiroOpen:220 portaoEscada:260 divisoriaBiombo:3800 divisoriaEstante:2400 divisoriaCorda:900
arvore:450 arbusto:90 mesaExt:650 pinheiro:380 palmeira:750 canteiro:320 espreguicadeira:750 guardaSol:550 bancoJardim:750 balanco:1200 casinhaPet:380 arvoreFrutifera:220 ipe:380 ipeRosa:380 cipreste:180 bananeira:90 bambu:260 agave:220 cercaVivaItem:220 topiaria:280 hortensias:160 roseira:90 lavanda:180
jardineira:140 hortaElevada:550 vasoGrande:480 pedrasJardim:450 piscinaInflavel:1400 sofaVaranda:2400 conjuntoVaranda:3200 cadeiraAdirondack:650 cadeiraSuspensa:1100 redeDescanso:320 balancoVaranda:1600 mesaPicnic:1200 mesaGuardaSol:1900 ombrelone:1400 tenda:650 churrasqueiraBafo:750 churrasqueiraGas:2800
churrasqueiraTambor:450 fogueira:1100 mesaFogo:3500 playground:6500 escorregador:850 gangorra:480 camaElastica:1800 tanqueAreia:450 cestaBasquete:1100 traveGol:550 pinguePongue:1600 espetoLuz:110 varalLuzes:220 mangueira:180 galinheiro:1200 jabuticabeira:650 coqueiro:650 salgueiro:320 flamboyant:350 mandacaru:380
primavera:750 girassois:180 samambaiaJardim:550 gramaAlta:120 floreiraAlta:550 vasoVietnamita:750 sofaPalete:1400 sofaVime:4200 dayBedExterno:4800 redeSuporte:950 espreguicadeiraDupla:1500 bancoRedondoArvore:1800 mesaExternaMadeira:3200 tendaBeduina:850 casaArvore:12000 paredeEscalada:3200 amarelinha:120
academiaExterna:2200 defumador:1800 lenheiro:420 chafarizPassaros:320 gnomo:180 espantalho:150 hortaMandala:900 casinhaFerramentas:2200 carrinhoMao:280 cortadorGrama:1100
camaCasal:1500 camaQueen:2400 camaSolteiro:850 berco:950 criado:320 comoda:850 guardaRoupa:2200 escrivaninha:650 cadeiraEsc:650 espelho:320 camaKing:3500 beliche:1500 penteadeira:850 closet:2400 camaBox:1800 camaViuva:1300 camaSuperKing:4800 camaDossel:3800 camaJaponesa:2200 camaBau:2600 camaAuxiliar:1500
daybed:1700 camaMontessori:950 camaCarro:1300 camaAlta:2200 treliche:2400 moises:480 trocador:950 poltronaAmamentacao:1400 cabeceira:750 recamier:750 bau:650 guardaRoupaCorrer:3800 guardaRoupaEspelho:3500 guardaRoupaCanto:4500 guardaRoupaInfantil:1200 closetSapatos:3200 closetIlha:3800 arara:280 cabideiro:180 sapateira:420
criadoSuspenso:260 criadoRedondo:320 comodaAlta:950 comodaEspelho:1400 penteadeiraCamarim:1400 espelhoPe:420 escrivaninhaL:1100 mesaGamer:3800 cadeiraGamer:1100 gaveteiro:380 arquivo:750 mesaInfantil:420 organizador:380 cabana:280 cavalinho:320 tapetePelucia:380 luminariaLeitura:180 computador:3500 notebook:3800 impressora:950
camaCapitone:3800 camaRedonda:5500 camaPalete:850 camaFerro:1300 camaEstante:3200 camaEmbutida:7500 camaCasinha:1500 camaNavio:4500 camaPrincesa:5500 bercoRedondo:1900 bercoMultifuncional:1900 mobile:160 cadeirinhaBalanco:480 banheiraBebe:260 guardaRoupaPortaVidro:6500 guardaRoupaSolteiro:1100 guardaRoupaColonial:3800
closetL:8500 araraParede:320 sapateiraGiratoria:950 sapateiraBanco:480 criadoRetro:380 criadoTronco:450 criadoLivros:420 comodaRetro:1100 comodaBombe:1900 penteadeiraRetro:1300 escrivaninhaSuspensa:420 escrivaninhaRegulavel:2200 estacaoDupla:2600 cadeiraEscTela:1100 bebeTapete:240 ursoPelucia:280 lousaInfantil:220 casaBonecas:650
sofa3:2600 sofa2:1800 poltrona:950 mesaCentro:480 rack:850 tv:2600 estante:750 tapete:550 mesa4:1500 mesa6:2600 cadeira:260 luminaria:320 pendente:260 planta:180 sofaL:4200 pufe:220 aparador:650 mesaRedonda:1700 piano:12000 lareiraEletrica:2200 lareiraEcologica:1600
estanteLivros:950 estanteLivrosLarga:1900 estanteBiblioteca:8500 estanteEscadaMovel:8500 estanteCanto:2200 estanteBaixa:650 estanteGiratoria:1100 estanteLivrosVidro:1900 estanteIndustrial:950 estanteEscada:420 estanteNichos:950 estanteDivisoria:1600 estanteParede:380 cristaleiraClassica:3200 cristaleiraTresPortas:4500
cristaleiraVidro:1900 cristaleiraCanto:2400 cristaleiraBaixa:2200 cristaleiraBar:3500 cristaleiraEspelhada:2800 cristaleiraProvencal:3800 sofa4:3800 sofaRetratil:3500 sofaCama:2200 sofaCurvo:6500 sofaModular:6800 namoradeira:1300 chaise:1900 poltronaReclinavel:2200 poltronaEgg:1900 poltronaPuff:1800 cadeiraBalanco:850
cadeiraEstofada:480 cadeiraBracos:550 banco:380 banquinho:140 mesaCentroRedonda:550 mesasNinho:650 mesaCentroVidro:650 mesaLateral:260 buffet:1500 painelTv:3800 homeTheater:2200 adega:650 barSala:2400 carrinhoBar:650 mesa2:950 mesaRedonda6:3200 mesa8:4200 mesa10:5800 mesaBancos:1900 mesaJantar:1500 pianoCauda:65000 sinuca:4500
pebolim:1500 aquario:1900 caixaSom:1200 soundbar:1200 tvGrande:5500 luminariaArco:650 luminariaTripe:420 mesaCavaletes:750 arranhador:280 sofaChesterfield:4800 sofaFuton:1600 sofaIlha:7500 sofaOrganico:6500 conversadeira:1900 puffGigante:380 poltronaBerger:1500 poltronaGiratoria:1600 poltronaPalhinha:1300 cadeiraPalhinha:480
cadeiraAcrilico:380 mesaTronco:1300 mesaCentroRodizio:420 mesaCentroNichos:480 mesaApoioC:220 mesaOval8:4800 mesa12:7500 mesaPoker:1600 mesaXadrez:850 rackRetro:950 painelRipadoTv:6500 telaProjetor:650 projetor:3200 tvCavalete:3800 fliperama:4500 jukebox:8500 harpa:18000 secretaria:1600 mancebo:950 estanteOndulada:1800
estanteLivrosSuspensa:1400 estanteLivrosPorta:6500 estanteLivrosColuna:480 cristaleiraOvalada:3200 cristaleiraIndustrial:1600 cristaleiraRustica:2400 cristaleiraSuspensa:900 brasaChao:850
lavadora:2400 secadora:4200 varal:160 ar:3000 lavadoraTopo:1900 torreLavanderia:8500 lavanderiaCompleta:9500 tanquinho:650 armarioServico:850 armarioVassouras:650 aereoLavanderia:420 estanteAco:280 varalChao:160 varalParede:180 varalExterno:450 tabuaPassar:180 cestoRoupaLimpa:90 aspirador:550 aspiradorVertical:850 roboAspirador:1600
kitLimpeza:110 escadaDobravel:240 lixeirasReciclagem:320 containerLixo:380 botijao:320 gerador:3200 extintor:180 bancadaFerramentas:1200 carrinhoFerramentas:1100 caixasMudanca:60 camaPet:140 comedouro:70 caixaAreia:120 gaiola:220 maquinaCostura:1500 coneSinal:40 suporteBike:180 tabuaPassarParede:420 lavaPet:2400
lavadoraRetro:3200 lavadoraPreta:5500 lavadorasDuplas:8500 centrifuga:750 secadoraParede:1900 lavanderiaEmbutida:8500 varalEletrico:1500 varalTorre:260 varalMao:380 passadeiraVapor:380 ferroPassar:140 tabuaArmario:950 cestosLavanderia:220 prateleiraLimpeza:140 carrinhoLimpeza:750 mopBalde:120 lavadoraPressao:750
aspiradorAguaPo:550 armarioFerramentas:380 estanteGaragem:650 compressor:1300 soprador:650 lixeiraAutomatica:220 lixeiraRua:380 composteira:320 casaGato:350
petPenico:90 petPenicoPoste:110 petPenicoGrama:160 petPenicoParede:160 petPenicoAuto:1400 petTapete:60 petTapeteBandeja:80 petAreia:50 petAreiaFechada:180 petAreiaRobo:3500 petAreiaMovel:650 petAreiaCanto:110 petLixeira:380 petBebedouroFonte:140 petBebedouroInox:220 petBebedouroFlor:150 petBebedouroGarrafa:60
petBebedouroParede:70 petBebedouroCeramica:60 petBebedouroQuintal:320 petBebedouroDuplo:260 petComedouroAuto:380 petComedouroAlto:180 petComedouroTriplo:120 petComedouroLento:50 petComedouroGaveta:1700 petRacao:160 petRacaoMadeira:420 petCamaQuadrada:180 petCamaSofa:320 petCamaSuspensa:180 petCamaIglu:160 petCabana:220
petCasinhaVaranda:950 petCasinhaMadeira:550 petCasinhaGato:380 petJanela:120 petCasaCoelho:750 petCercado:320 petPortao:240 petTransporte:180 petGuias:120 petEscadinha:180 petRampa:220 petBanheira:1200 petArranhadorTorre:550 petArranhadorPoste:120 petArranhadorCacto:180 petArranhadorPapelao:60 petTunel:80 petRoda:1100
petBrinquedos:140 petAgility:220 petHamster:220 petViveiro:950 petPoleiro:260 petAquarioRedondo:120 petAquarioBancada:550 petTerrario:750
luzCogumelo:260 luzGlobo:160 luzBanqueiro:280 luzTripeMesa:180 luzConcreto:180 luzGarrafa:320 luzArticulada:180 luzMesaLed:160 luzPapel:220 luzCanto:260 luzEstante:320 luzMesinha:420 luzLeituraPiso:280 luzTocheiro:320 luzBola:280 luzGalhos:480 luzTambor:480 luzGaiola:180 luzMadeiraRipas:380 luzCascata:1900
luzConeTrio:420 luzBalao:220 luzFume:260 luzLustreModerno:1100 luzPlafonNuvem:220 luzPlafonAros:480 luzArandelaGlobo:220 luzArandelaMeia:180 luzArandelaTubo:240 luzArandelaPalha:200 luzArandelaLeitura:220 luzSolarEstaca:60 luzTocha:90 luzPedra:550 luzHexagonos:320 luzLava:140 luzLua:90 luzCordao:80 luzCinema:110 luzEstrelas:140 luzSal:90 luzVelasLed:120
escMesaDiretor:3200 escMesaL:1400 escMesaCanto:950 escMesaDivisoria:1300 escMesaQuatro:4200 escMesaEsteira:4800 escMesaVidro:1100 escReuniao6:5200 escReuniao10:12000 escReuniaoRedonda:3200 escRecepcao:2800 escRecepcaoCurva:6500 cadeiraEscDiretor:1600 cadeiraEscSimples:380
cadeiraEscVisita:380 cadeiraEscAlta:650 cadeiraEscJoelhos:550 cadeiraEscBola:320 escLongarina:850 escArquivoLateral:1300 escGaveteiro:420 escArmario:950 escArmarioPastas:1300 escEstantePastas:750 escGuardaVolumes:1400 escCofre:900 escServidor:4500 escQuadroBranco:280
escQuadroRodas:750 escQuadroCortica:120 escQuadroPlano:220 escFlipchart:280 computadorDuplo:5200 computadorTudo:4500 computadorCurvo:6500 notebookSuporte:4200 escMultifuncional:9500 escTriturador:480 escTelefone:180 escOrganizador:80 escBandejas:90 escLuminaria:180
escLixeira:60 escDivisoria:750 escCabine:18000 escCarrinho:380 artCavaleteEstudio:950 artCavaleteMesa:140 artCavaleteInfantil:320 artTelas:260 artEstanteTelas:1400 artSecador:1500 artCarrinho:380 artPinceis:90 artPaleta:70 artTintas:320
artPrateleiraTintas:750 artSpray:900 artPrancheta:950 artMesaLuz:1100 artMesaAtelie:2400 artMesaInfantil:380 artMapoteca:3200 artManequimDesenho:60 artGesso:220 artTorno:4200 artTornoMesa:120 fornoCeramica:9500 artEstanteCeramica:1300 artArgila:120
artEsmaltes:380 artPedestal:1400 artMarmore:6500 artMobile:1800 artManequim:380 artMaquinaIndustrial:2800 artOverloque:1800 artMaquinaPortatil:1100 artMaquinaPedal:900 artMesaCorte:1600 artTecidos:2400 artLinhas:380 artAviamentos:450 artTear:4500
artTearParede:280 artRoca:900 artLas:650 artCestoLas:160 artPrensa:7500 artSerigrafia:3200 artOurives:2600 artBanqueta:280 artModelo:950 artFundoFoto:650 artSoftbox:420 artRingLight:220 artCamera:5500 ofiMarceneiro:2200
ofiBancadaAco:3800 ofiBancadaDobravel:480 ofiCavaletes:350 ofiEletronica:2600 ofiSerraMesa:3200 ofiSerraFita:4800 ofiSerraEsquadria:2400 ofiSerraTico:1300 ofiTornoMadeira:2600 ofiPlaina:5500 ofiLixadeira:950 ofiColetor:2600 ofiCnc:14000 ofiLaser:18000
ofiImpressora3d:2200 ofiFuradeiraColuna:2800 ofiTornoMetal:38000 ofiEsmeril:380 ofiMorsa:280 ofiBigorna:1500 fornoForja:3200 ofiSolda:2800 ofiMascara:220 ofiPrensa:2200 ofiSerraMetal:1100 ofiPainel:1200 ofiArmario:1800 ofiCabineteAco:1500
ofiParafusos:180 ofiCaixinhas:480 ofiCaixa:160 ofiCaixaRodas:750 ofiFuradeira:650 ofiGrampos:480 ofiMadeiras:850 ofiChapas:750 ofiLatas:900 ofiEpi:320 ofiBanqueta:260 ofiElevador:13000 ofiMacaco:450 ofiCavaletesCarro:220
ofiPneus:900 ofiPilhaPneus:1200 ofiGuincho:1900 ofiEsteira:280 ofiTambor:950 ofiLavadoraPecas:1600 ofiSuporteBike:1500 ofiCarregadorBateria:750
imp3Fechada:4200 imp3Cores:7500 imp3Delta:3200 imp3Mini:1900 imp3Grande:22000 imp3Esteira:7500 imp3Resina:1800 imp3ResinaGrande:4500 imp3Argila:16000 imp3Estante:21000 imp3Movel:6200 imp3Bancada:9500 imp3Scanner:3800 imp3Caneta:180
imp3Rolo:100 imp3Pilha:800 imp3EstanteRolos:3800 imp3ParedeRolos:3000 imp3Secador:380 imp3CaixaSeca:950 imp3Resinas:560 imp3Lavadora:950 imp3Ferramentas:220 imp3Bicos:120 imp3Placas:600 imp3Cabine:350 imp3Pintura:750 imp3Recicladora:9500 imp3Sobras:60
feito3Torcido:70 feito3Ondas:70 feito3Facetado:80 feito3Vazado:90 feito3Chao:480 feito3Irrigavel:70 feito3VasoRobo:60 feito3VasoParede:180 feito3LuzEspiral:140 feito3LuzTrelica:160 feito3LuzPlissada:180 feito3Litofania:130 feito3Pendente:280
feito3Dragao:90 feito3Polvo:35 feito3Dino:60 feito3Barquinho:25 feito3Foguete:60 feito3Castelo:220 feito3Xadrez:160 feito3Engrenagens:70 feito3Miniaturas:120 feito3Robo:80 feito3Carrinho:50
feito3No:110 feito3Gato:90 feito3Busto:110 feito3Cacto:60 feito3Torre:90 feito3Maquete:350 feito3Nome:120 feito3Relevo:240 feito3Relogio:220 feito3Paineis:260
feito3Fone:60 feito3Celular:30 feito3Notebook:80 feito3Canetas:45 feito3Modulos:120 feito3Controles:60 feito3Copos:50 feito3Chaves:45 feito3Ganchos:50 feito3Livros:70 feito3Temperos:80 feito3Caixa:40 feito3Gaveteiro:160`);

/** Não entram na conta: pessoas, animais, veículos e formas livres. O resto do ar-condicionado já está no preço dele. */
export const OUT = new Set(`pessoa crianca mulher cachorro gato idoso cadeirante bebe carro moto bicicleta carroHatch carroSuv picape van trailer barco patinete carroConversivel carroFusca carroEletrico motorhome quadriciclo trator skateBike caiaque
bloco cilindro esfera coneLivre tuboLivre molduraLivre cupulaLivre cuboVazado piramideLivre prismaL condensadora
caoLabrador caoGolden caoPastor caoHusky caoDalmata caoRottweiler caoBorder caoBeagle caoBulldog caoPug caoPoodle caoShihTzu caoYorkshire caoDachshund caoLulu caoCaramelo gatoSiames gatoPersa gatoMaineCoon gatoSphynx gatoBengal gatoRagdoll gatoBritish gatoFold gatoAzulRusso gatoAbissinio gatoAngora gatoMunchkin gatoBobtail gatoNoruegues gatoBombaim gatoTricolor coelhoAngora coelhoLop coelhoLeao coelhoHolandes coelhoGigante hamsterSirio hamsterRusso hamsterChines hamsterRoborovski hamsterAngora porquinhoIngles porquinhoAbissinio porquinhoPeruano porquinhoSkinny porquinhoCoroado aveCalopsita avePeriquito avePapagaio aveCanario aveArara peixeBetta peixePalhaco peixeDourado peixeDisco peixeNeon tartarugaJabuti tartarugaTigreDagua tartarugaCaixa tartarugaCascoMole tartarugaSulcata lagartoIguana lagartoCamaleao lagartoGecko lagartoTeiu lagartoDragao galinhaCaipira galinhaCarijo galinhaSedosa galinhaPolonesa galinhaGalo`.trim().split(/\s+/));

/** Item novo no catálogo, ainda sem preço aqui: valor típico do ambiente dele para 1 m³ de tamanho. */
const TYPICAL: Record<string, number> = { Sala: 1200, Quarto: 1300, Cozinha: 1800, Banheiro: 1500, Serviço: 900, 'Escritório': 1200, 'Arte e ateliê': 900, Oficina: 1200, 'Impressão 3D': 900, Decoração: 500, Pet: 900, Iluminação: 1200, Estrutura: 1500, Elétrica: 900, Externo: 600 };

export type Side = 'obra' | 'decor' | 'fora';
export function itemPrice(d: { type: string; group: string; w: number; d: number; h: number }): { side: Side; price: number; point?: boolean; known: boolean } {
  const t = d.type;
  if (OUT.has(t)) return { side: 'fora', price: 0, known: true };
  if (t in POINTS) return { side: 'obra', price: POINTS[t], point: true, known: true };
  if (t in OBRA) return { side: 'obra', price: OBRA[t], known: true };
  if (t in DECOR) return { side: 'decor', price: DECOR[t], known: true };
  const m3 = (d.w * d.d * d.h) / 1e6;
  return { side: d.group === 'Estrutura' ? 'obra' : 'decor', price: Math.max(40, Math.round(((TYPICAL[d.group] ?? 800) * Math.max(0.02, m3) ** 0.6) / 10) * 10), known: false };
}
/** Todos os tipos com preço, para conferir com o catálogo nos testes. */
export const PRICED = [...Object.keys(OBRA), ...Object.keys(DECOR), ...Object.keys(POINTS), ...OUT];
