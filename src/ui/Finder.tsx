import { Search } from 'lucide-react';
import { setLook } from '../editor/look';
import type { AreaKind, LineKind } from '../model/types';
import { AREAS, LINES } from '../model/catalog';
import { ROOF_EXTRAS, ROOF_KINDS } from '../model/roof';
import { isolateRoom, linkAll, openRoof, setTool, useEditor, type Panel, type Tool } from '../store';
import { preset } from './Catalog';
import { flash, show, type Open } from './dialog';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Abre o painel e leva até o grupo ou campo com este nome. */
function reveal(panel: Panel, title: string) {
  useEditor.setState({ panel, selection: null, tool: 'mover', ...(panel === 'cena' ? { view: '3d' as const, roofing: false, roofKind: null } : panel === 'exibir' ? { view: '2d' as const } : {}) });
  let tries = 0;
  const look = () => {
    const box = document.querySelector('.panel.menu > .fields');
    const hit = [...(box?.querySelectorAll('summary, h3, .btn, .check, .field > span:first-child') ?? [])].find((e) => e.textContent!.startsWith(title));
    // O 3D pode demorar a abrir na primeira vez.
    if (!hit) { if (tries++ < 40) setTimeout(look, 50); return; }
    for (let d = hit.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
    const spot = hit.closest<HTMLElement>('details, .field, .check, .btn, h3')!;
    spot.scrollIntoView({ block: 'start' });
    spot.classList.add('here');
    setTimeout(() => spot.classList.remove('here'), 2500);
  };
  setTimeout(look, 30);
}

interface Entry { name: string; where: string; words?: string; run: () => void }
const tool = (name: string, t: Tool, words = '', more = {}): Entry => ({ name, where: 'Ferramenta', words, run: () => { useEditor.setState({ view: '2d', panel: null, ...more }); setTool(t); } });
const open = (name: string, k: Open, words = '', arg = ''): Entry => ({ name, where: 'Planejar', words, run: () => { useEditor.setState({ panel: null }); show(k, arg); } });
const at = (name: string, panel: Panel, title: string, words = ''): Entry => ({ name, where: { menu: 'Menu do projeto', cena: 'Cena 3D', exibir: 'Exibir', mais: 'Mais' }[panel as string] ?? '', words, run: () => reveal(panel, title) });
/** Funções que dependem de algo escolhido na planta: explica onde tocar. */
const tip = (name: string, what: string, words = ''): Entry => ({ name, where: 'Como fazer', words, run: () => { useEditor.setState({ view: '2d', panel: null, selection: null }); setTool('mover'); flash(what); } });

const ENTRIES: Entry[] = [
  tool('Desenhar cômodo', 'comodo', 'quarto sala novo'), tool('Desenhar parede', 'parede'), tool('Escolher vários móveis', 'varios', 'selecionar alinhar agrupar'),
  tool('Trena', 'trena', 'medir distancia'), tool('Cota', 'cota', 'medida fixa'), tool('Texto na planta', 'texto', 'escrever'), tool('Nota', 'nota', 'lembrete anotar'),
  ...(Object.keys(AREAS) as AreaKind[]).map((k) => tool(AREAS[k].name, 'area', 'area externa quintal terreno', { areaKind: k })),
  ...(Object.keys(LINES) as LineKind[]).map((k) => tool(LINES[k].name, 'linha', 'muro cerca linha', { lineKind: k })),
  open('Cozinha planejada', 'cozinha', 'armario modulo bancada'), open('Conferir planta', 'conferir', 'erros problemas acessibilidade'), open('Simulação estrutural', 'estrutura', 'estrutura laje viga pilar peso carga aguenta engenheiro balanco rachadura problemas'), open('Definir paredes, vigas e pilares estruturais', 'estrutura', 'espessura engrossar grossa sustenta estrutural vedacao viga pilar parede peso aguenta', 'partes'), open('Engrossar a laje', 'estrutura', 'espessura laje grossa vao balanco cede desce concreto', 'partes'), open('Material das paredes', 'estrutura', 'bloco concreto estrutural tijolo baiano ceramico drywall steel frame wood frame taipa adobe ecologico alvenaria mpa fbk', 'partes'), open('Colunas dentro da parede', 'estrutura', 'coluna pilar reforcar parede estrutural resistencia', 'partes'), open('Corrigir com vigas e pilares', 'estrutura', 'corrigir viga pilar coluna reforco estrutura simulacao arrumar'), open('Lista e custos', 'custos', 'orcamento preco material quanto custa estimativa total valor'), open('Custo da obra', 'custos', 'construcao estimativa orcamento preco quanto custa construir reforma'), open('Custo da decoração', 'custos', 'moveis eletros estimativa orcamento preco quanto custa mobiliar'),
  tip('Parede seguir a de baixo', 'Toque em uma parede e, nos ajustes, em Seguir a parede de baixo.', 'ligar parede andar cima juntas vincular'), { name: 'Ligar todas as paredes alinhadas entre andares', where: 'Andares', words: 'parede seguir baixo cima juntas vincular mover', run: linkAll },
  open('Lista de objetos', 'objetos', 'esconder travar achar'), open('Tarefas da obra', 'tarefas', 'cronograma prazo reforma'), open('Quadro de ideias', 'quadro', 'referencia inspiracao cores'),
  open('Link para compartilhar', 'link', 'enviar whatsapp mandar'), open('Versões', 'versoes', 'historico voltar antiga backup'), open('Relatório em PDF', 'relatorio', 'imprimir impressao'), open('Galeria de fotos', 'galeria', 'video imagens'), open('Conta', 'conta', 'entrar login nuvem google'), open('Instalar o app', 'instalar', 'baixar aplicativo celular icone tela inicial android iphone'), open('Privacidade e dados', 'privacidade', 'lgpd politica excluir conta apagar baixar meus dados'),
  at('Cômodo pronto', 'mais', 'Cômodo pronto', 'forma l t u redondo hexagono'), at('Mobiliar o andar', 'mais', 'Mobiliar e decorar', 'moveis automatico estilo decorar'), at('Meus conjuntos', 'mais', 'Meus conjuntos', 'guardar moveis'),
  at('Desenhar por cima de foto, PDF ou DXF', 'mais', 'Desenhar por cima', 'fundo imagem planta escaneada importar autocad'), at('Girar ou espelhar o andar', 'mais', 'Girar ou espelhar', 'virar inverter'),
  at('Andares', 'menu', 'Andares', 'piso segundo sobrado'), at('Subsolo', 'menu', 'Subsolo', 'porao garagem'), at('Pé-direito e cor de fora', 'menu', 'Ajustar', 'altura parede fachada pintura copiar andar excluir'), at('Altura da casa acima do terreno', 'menu', 'Altura da casa'),
  { name: 'Telhado: ver e colocar itens', where: 'Telhado', words: 'cobertura claraboia placa solar em cima', run: () => openRoof() },
  { name: 'Onde tem telhado', where: 'Telhado', words: 'cobertura escolher comodo area sem telhado patio terraco varanda garagem', run: () => { openRoof(); useEditor.setState({ roofTab: 'onde' }); } },
  ...ROOF_KINDS.map((k): Entry => ({ name: `${ROOF_EXTRAS[k].name} no telhado`, where: 'Telhado', words: ROOF_EXTRAS[k].tags, run: () => openRoof(k) })),
  at('Tipo, inclinação e cor do telhado', 'menu', 'Telhado', 'aguas laje beiral platibanda mansarda caimento telha tipos borboleta dente de serra arco curvo abobada embutido holandes cruzado tres aguas desencontradas frances metalico'), at('Baixar arquivos', 'menu', 'Baixar arquivos', 'png svg dxf cad copia exportar imagem salvar'),
  at('Estilo do desenho', 'exibir', 'Estilo do desenho', 'preto branco tecnico colorido'), at('Mostrar ou esconder camadas', 'exibir', 'Mostrar', 'grade medidas nomes norte eletrica hidraulica'), at('Metros ou pés', 'exibir', 'Medidas em', 'unidade'), at('Espessura das paredes novas', 'exibir', 'Espessura'), at('Travar paredes ou móveis', 'exibir', 'Travar', 'bloquear prender'), at('Encaixar na grade', 'exibir', 'Encaixar', 'ima alinhar'),
  at('Sol, hora do dia e nuvens', 'cena', 'Sol e luz', 'noite luz mes norte ceu terreno sombra luminaria'), at('Vistas retas, corte e raio X', 'cena', 'Como ver a casa', 'fachada frente cima maquete cortar paredes baixas'), at('Câmeras salvas', 'cena', 'Câmeras salvas', 'vista guardar'),
  at('Abrir e fechar portas, janelas e armários', 'cena', 'Como ver a casa', 'porta janela armario geladeira gaveta eletro abrir tudo fechar tudo'),
  at('Qualidade e realismo do 3D', 'cena', 'Realismo', 'leve pesado travando lento desempenho reflexo refracao vidro foco desfoque bloom brilho poeira raio cor cinema efeito grafico'),
  at('Foto realista, 360° e vídeo', 'cena', 'Fotos e vídeo', 'render filme gravar panorama'), at('Baixar em 3D', 'cena', 'Baixar em 3D', 'glb obj stl impressao'),
  { name: 'Personalizar o boneco', where: 'Cena 3D', words: 'avatar personagem pessoa terceira pessoa roupa cabelo pele rosto altura corpo barba oculos chapeu', run: () => { useEditor.setState({ panel: null }); show('boneco'); } },
  { name: 'Isolar um cômodo', where: 'Planta e 3D', words: 'ver so um quarto sozinho separado girar rotacionar quarta parede invisivel transparente esconder casa', run: () => isolateRoom() },
  { name: 'Passear pela casa', where: 'Cena 3D', words: 'andar caminhar dentro primeira terceira pessoa', run: () => { useEditor.setState({ view: '3d', panel: null, selection: null, tool: 'mover' }); setLook({ walking: true, flat: null }); } },
  tip('Pintar paredes ou pôr revestimento', 'Toque no meio de um cômodo e abra os ajustes dele. A cor e o revestimento ficam lá.', 'cor tinta azulejo papel de parede rodape'), tip('Trocar o piso', 'Toque no meio de um cômodo e abra os ajustes dele. O piso está logo depois das medidas.', 'chao madeira ceramica porcelanato teto'),
  tip('Forro, sanca e vigas', 'Toque no meio de um cômodo, abra os ajustes e procure “Forro”.', 'gesso teto spots led'), tip('Parede curva, meia parede ou de vidro', 'Toque em uma parede, abra os ajustes e procure “Altura e forma”.', 'mureta divisoria arredondada'),
  tip('Escolher a parede inteira ou só um trecho', 'Toque duas vezes na parede para alternar entre a reta inteira e o trecho entre as paredes que a cruzam. O que você mudar vale para o que estiver escolhido.', 'selecionar dois cliques linha pedaco dividir repartir excluir espessura'),
  tip('Parede de cobogó', 'Toque em uma parede, abra os ajustes e procure “Parede de cobogó”.', 'elemento vazado'), tip('Demolir ou marcar parede nova', 'Toque em uma parede e abra os ajustes: “Na reforma” fica no começo.', 'reforma estrutural'), tip('Ver a parede de frente', 'Toque em uma parede, abra os ajustes e toque em “Ver a parede de frente”.', 'elevacao'),
  tip('Espelhar escada ou inverter a subida', 'Toque na escada. Os botões “Espelhar lados” e “Inverter subida” aparecem logo abaixo do nome dela.', 'flipar virar inverter escadas lado sentido rampa'),
  tip('Conferir e ajustar os degraus da escada', 'Toque na escada. A altura e a pisada dos degraus aparecem abaixo do nome, com o botão “Ajustar” quando algo está fora da norma.', 'degrau espelho piso pisada blondel norma nbr calcular escada furo laje'),
  tip('Usar o espaço embaixo da escada', 'Toque em uma escada vazada, como a “Escada em L flutuante”, e em “Pôr um móvel embaixo”. O app mostra a altura livre em cada ponto.', 'escada flutuante vazada baixo armario despensa home office aproveitar'),
  tip('Bagageiro e suporte de bicicleta no carro', 'Toque no carro, abra os ajustes e procure “Bagageiro e bicicletas”.', 'veiculo teto traseira rack mala bau bike'),
  { name: 'Ver um item grande em 3D', where: 'Itens', words: 'segurar girar visualizar rotacionar zoom catalogo movel detalhe', run: () => { useEditor.setState({ panel: 'catalogo', selection: null, replacing: null }); flash('Segure o dedo em um item para ver ele grande e girar.'); } },
  tip('Trocar um móvel, porta ou janela por outro modelo', 'Toque nele na planta. Os outros modelos do mesmo tipo aparecem em miniatura, e é só tocar em um.', 'variante alternar substituir estante sofa opcoes'), tip('Girar, duplicar ou trocar um móvel por qualquer item', 'Toque no móvel. Girar e duplicar ficam na barra, e “Trocar por outro item” fica nos ajustes.', 'substituir copiar rotacionar'),
];

/** Busca por qualquer função do app, com as palavras que a pessoa usaria. */
export function Finder({ q, setQ }: { q: string; setQ: (q: string) => void }) {
  const words = plain(q).split(/\s+/).filter((w, _, l) => w.length > 2 || l.length === 1).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w));
  const rank = (e: Entry) => (plain(e.name).startsWith(words[0] ?? '') ? 0 : words.every((w) => plain(e.name).includes(w)) ? 1 : 2);
  const found = q.trim() ? ENTRIES.filter((e) => { const s = plain(`${e.name} ${e.words}`); return words.every((w) => s.includes(w)); }).sort((a, b) => rank(a) - rank(b)).slice(0, 12) : [];
  return <>
    <label className="finder wide"><Search size={17} /><input type="search" aria-label="Buscar função" placeholder="Buscar função: telhado, foto" value={q} onChange={(e) => setQ(e.target.value)} /></label>
    {q.trim() && <ul className="found wide">
      {found.map((e) => <li key={e.where + e.name}><button onClick={() => { setQ(''); e.run(); }}>{e.name}<small>{e.where}</small></button></li>)}
      <li><button onClick={() => { preset.q = q.trim(); useEditor.setState({ panel: 'catalogo', selection: null, replacing: null }); }}>{`Procurar “${q.trim()}” nos móveis e portas`}<small>Itens</small></button></li>
    </ul>}
  </>;
}
