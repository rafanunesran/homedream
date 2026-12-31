import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Box, House, Search, Sparkles, Star, Wind, X } from 'lucide-react';
import { CATALOG, GROUPS, itemDef, LINES, OPENINGS, type CatalogItem } from '../model/catalog';
import { COBOGOS } from '../model/cobogo';
import { STYLES, styleKey } from '../model/openings';
import { CobogoIcon } from './CobogoIcon';
import { newItem } from '../model/templates';
import { uid, type OpeningKind, type RoofExtraKind, RoofKind } from '../model/types';
import { ItemSymbol } from '../editor/ItemSymbol';
import { putBlob } from '../storage/blobs';
import { loadList, saveList } from '../storage/local';
import { fitsKind, ROOF_EXTRAS, ROOF_KINDS, ROOF_SETS, roofLabel, wrongRoof } from '../model/roof';
import { addItem, openRoof, useEditor, useFloor } from '../store';
import { flash } from './dialog';
import { useWishes } from '../storage/wishes';
import { Wishes } from './Wishes';
import { ItemView, useHold } from './ItemView';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const FRONT: Record<OpeningKind, string> = {
  porta: 'M14 44V6h20v38M30 25v3', portaDupla: 'M8 44V6h32v38M24 6v38M21 25v3M27 25v3', correr: 'M4 44V8h40v36zM24 8v36M20 24v6',
  garagem: 'M4 44V10h40v34M4 18h40M4 26h40M4 34h40', vao: 'M12 44V6h24v38', janela: 'M6 12h36v24H6zM24 12v24M4 39h40', basculante: 'M14 14h20v20H14zM14 24h20',
  celeiro: 'M4 6h40M10 6v3M26 6v3M8 9h22v35H8zM8 9l22 35M30 9L8 44', sanfonada: 'M10 44V6h28v38M15 6v38M20 6v38M25 6v38M30 6v38', arco: 'M12 44V20a12 12 0 0 1 24 0v24',
  fixa: 'M6 12h36v24H6zM12 30l8-10M4 39h40', redonda: 'M24 10a14 14 0 1 0 .01 0M24 10v28M10 24h28', veneziana: 'M6 12h36v24H6zM24 12v24M9 17h12M9 22h12M9 27h12M9 32h12M27 17h12M27 22h12M27 27h12M27 32h12',
};
const SPECIAL = { telhado: 'Telhado', favoritos: 'Favoritos', recentes: 'Recentes', planta: 'Nesta planta' } as const;
type Tab = (typeof GROUPS)[number] | keyof typeof SPECIAL;
const OPENING_TABS: Tab[] = ['Portas', 'Janelas', 'Cobogó'];
const TABS: Tab[] = [...GROUPS.slice(0, 3), 'telhado', ...GROUPS.slice(3), 'favoritos', 'recentes', 'planta'];
/** Atalhos de cada aba: o nome do botão e o que ele procura no nome ou nas palavras do item. */
const CAFE = 'cafe|coador|prensa francesa|chaleira bico|garrafa termica|xicaras';
const CHIPS: Partial<Record<Tab, Record<string, string>>> = {
  Portas: { 'De abrir': '^porta', 'De correr': 'correr|celeiro|embutida', Vidro: 'vidro', Garagem: 'garagem', 'Portões': 'portao', 'Vãos': 'vao|arco' },
  Janelas: { 'De correr': 'correr', 'De abrir': 'abrir|folhas|francesa', Venezianas: 'veneziana', Fixas: 'fixa|vitro|tijolo', Redondas: 'redonda|oval|arco' },
  'Iluminação': { 'Pendentes e lustres': '^pendente|^lustre', 'De teto': '^plafon|^spot|^trilho|^perfil de led|^painel de led|^fita de led|^sanca|^ventilador', Abajures: '^abajur|^luminaria de (mesa|leitura)', 'De piso': '^luminaria (de (piso|arco)|tripe)|^luz de estudio|^mesa de luz', Arandelas: '^arandela|^lanterna de parede', Jardim: 'jardim|^poste|^balizador|^espeto|^refletor|^totem|^varal|^luz de degrau|^lanterna japonesa|de muro|em bola', Decorativas: '^luz decorativa|^letreiro|^placa|^vela|^lanterna com|^espelho|^nicho', 'Interruptores e sensores': '^interruptor|^dimmer|^minuteria|^sensor|^rele|^luz de emergencia' },
  Sala: { Cristaleiras: 'cristaleira', Estantes: 'estante', Lareiras: 'lareira', 'Sofás': 'sofa', Poltronas: 'poltrona|puff|chaise', Mesas: 'mesa', 'TV e som': 'tv|som|home', Aparadores: 'aparador|buffet|bar' },
  Quarto: { Camas: 'cama|berco|beliche', 'Guarda-roupas': 'guarda-roupa|closet|arara', Mesas: 'mesa|escrivaninha|penteadeira', 'Cômodas': 'comoda|bau|sapateira' },
  Cozinha: { 'Armários': 'armario|gabinete|paneleiro|balcao', Bancadas: 'bancada|ilha|pia|cuba', Aparelhos: 'geladeira|forno|fogao|cooktop|micro|lava|coifa|adega', Mesas: 'mesa|cadeira|banqueta', 'Lava-louças': 'lava-louca|lava-copos', Cafeteiras: CAFE },
  Banheiro: { Cubas: 'cuba|lavatorio|pia|gabinete', Vasos: 'vaso|bide|mictorio', Banho: 'chuveiro|ducha|box|banheira', 'Secadores de toalha': '^secador de toalhas|^toalheiro termico', 'Acessórios': 'toalh|espelho|papel|barra|^secador' },
  'Escritório': { Mesas: '^mesa (?!de reuniao)|^escriv', 'Reunião e recepção': '^mesa de reuniao|^balcao|^banco de espera', Cadeiras: '^cadeira', 'Arquivos e armários': '^arquivo|^gaveteiro|^armario|^estante|^cofre|^carrinho', Quadros: '^quadro|^cavalete|^tela|^projetor', Computadores: '^computador|^notebook|^impressora|^rack', 'Coisas de mesa': '^organizador|^bandejas|^telefone|^triturador|^luminaria|^lixeira', 'Divisórias e cabines': '^divisoria|^cabine' },
  'Arte e ateliê': { Pintura: '^cavalete|^telas|telas e quadros|secagem|tinta|^pote de pinceis|^tanque', Desenho: '^mesa de (desenho|luz|atelie|arte)|^mapoteca|^boneco|^formas|^tablado|^banqueta|^lousa', 'Cerâmica': 'ceramica|^torno|^blocos', Escultura: '^escultura|^busto', Costura: 'costura|tecido|^gaveteiro de aviamentos', 'Tear e lã': '^tear|^roca|novelos', 'Gravura e joias': '^prensa|serigrafia|ourives', Fotografia: '^fundo|^luz de estudio|^camera' },
  Oficina: { Bancadas: '^bancada', Marcenaria: '^serra (?!policorte)|^torno para|^plaina|^lixadeira|^coletor|madeiras|^carrinho de chapas|^aspirador', 'Metal e solda': '^furadeira de coluna|^torno mecanico|^esmeril|^morsa|^bigorna|^forja|solda|^prensa|policorte', 'CNC, laser e 3D': '^fresadora|laser|impressora 3d', Ferramentas: 'ferramentas|^furadeira sem|^gaveteiro|^painel|grampos|^armario|^estante|^kit|^escada|^banqueta', 'Mecânica': 'carro(s)?$|^macaco|pneus|^guincho|^esteira|^tambor|^lavadora|bicicleta|bateria|^compressor|^gerador|^extintor' },
  'Impressão 3D': { Impressoras: '^impressora|^estante com|^movel com|^bancada de impressao|^scanner|^caneta 3d', 'Filamento e resina': 'filamento|^garrafas de resina', 'Acessórios': '^lavadora|^kit|^placas|^cabine', Vasos: '^vaso', 'Luminárias': '^luminaria|^pendente', Brinquedos: '^(dragao|polvo|dinossauro|barquinho|foguete|castelo|xadrez|brinquedo|miniaturas|robo|carrinho)', Enfeites: '^(escultura|gato|busto|cacto|torre|maquete|nome|quadro|relogio|paineis)', 'Úteis': '^(suporte|porta-|organizador|ganchos|aparador|prateleira|caixa|gaveteiro) ?.*impress' },
  'Decoração': { 'Lava-louças': 'lava-louca|lava-copos', Cafeteiras: CAFE, Plantas: 'planta|vaso|cacto|palmeira|jardim', Luzes: 'luminaria|lustre|pendente|abajur|arandela', Tapetes: 'tapete', Paredes: 'quadro|espelho|relogio' },
  Pet: { Cachorros: '^cachorro', Gatos: '^gato', Coelhos: '^coelho', 'Hamsters e porquinhos': '^hamster|^porquinho', Aves: '^calopsita|^periquito|^papagaio|^canario|^arara-azul', Peixes: '^peixe', 'Tartarugas e lagartos': '^tartaruga|^lagarto', Galinhas: '^galinha |^galo', 'Penicos e banheiros': 'penico|higienico|caixa de areia|dejetos', Bebedouros: 'bebedouro', Comedouros: 'comedouro|racao', 'Camas e casinhas': '^cama|^caminha|^casinha|^casa|^canil', Arranhadores: 'arranhador|prateleiras para gato', Brinquedos: 'tunel|roda|brinquedos|agility', 'Passeio e segurança': 'guias|transporte|portao|cercado|rampa|escadinha|banh(o|eira) ', 'Gaiolas e aquários': 'gaiola|viveiro|poleiro|aquario|terrario|casa para coelho|passaros|galinheiro' },
  Estrutura: { Escadas: 'escada', Colunas: 'coluna|pilar|viga', 'Rampas e elevador': 'rampa|elevador' },
  Externo: { 'Piscina e água': 'piscina|fonte|spa|ofuro|lago', 'Móveis': 'mesa|cadeira|sofa|banco|rede|espreguicadeira', Plantas: 'arvore|arbusto|palmeira|canteiro|horta', 'Veículos': 'carro|moto|bicicleta|barco', Churrasco: 'churrasqueira|forno|fogueira' },
};

/** Imagem 3D feita quando o item aparece na tela. Antes disso, ou sem 3D, fica o desenho. */
function Thumb({ id, load, children }: { id: string; load: (tell: (url: string) => void) => Promise<() => void>; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null), [url, setUrl] = useState<string>();
  useEffect(() => {
    let stop: (() => void) | undefined, live = true;
    const eye = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !stop) { stop = () => {}; void load((u) => { if (live) setUrl(u); }).then((f) => { if (live) stop = f; else f(); }).catch(() => {}); }
      else if (!e.isIntersecting && stop) { stop(); stop = undefined; }
    }, { rootMargin: '160px' });
    eye.observe(box.current!);
    return () => { live = false; eye.disconnect(); stop?.(); };
  }, [id]);
  return <span ref={box} className="thumb">{url ? <img src={url} alt="" draggable={false} /> : children}</span>;
}

/** Imagem 3D do item, ou o desenho visto de cima. */
export function ItemThumb({ c }: { c: CatalogItem }) {
  const s = Math.max(c.w, c.d) * 1.12, top = <svg viewBox={c.tech ? `-14 -14 28 28` : `${-s / 2} ${-s / 2} ${s} ${s}`}><ItemSymbol bare item={{ ...newItem(c.type, 0, 0), elev: 0 }} /></svg>;
  return c.tech ? <span className="thumb">{top}</span> : <Thumb id={c.type} load={async (tell) => (await import('../editor/thumbs')).askItem(c.type, tell)}>{top}</Thumb>;
}
export function OpeningThumb({ kind, style }: { kind: OpeningKind; style?: string }) {
  return <Thumb id={style ?? kind} load={async (tell) => (await import('../editor/thumbs')).askOpening(kind, style, tell)}><svg viewBox="0 0 48 48"><path d={FRONT[kind]} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /></svg></Thumb>;
}

export function RoofThumb({ kind }: { kind: RoofExtraKind }) {
  return <Thumb id={kind} load={async (tell) => (await import('../editor/thumbs')).askRoof(kind, tell)}><House size={44} strokeWidth={1.2} /></Thumb>;
}

export function RoofKindThumb({ kind }: { kind: RoofKind }) {
  return <Thumb id={kind} load={async (tell) => (await import('../editor/thumbs')).askRoofKind(kind, tell)}><House size={44} strokeWidth={1.2} /></Thumb>;
}

function Tile({ c, star, onStar }: { c: CatalogItem; star: boolean; onStar: () => void }) {
  return (
    <div className="tile">
      <button data-peek={`item|${c.type}`} onClick={() => { saveList('recentes', [c.type, ...loadList('recentes').filter((t) => t !== c.type)].slice(0, 24)); addItem(c.type); }}>
        <ItemThumb c={c} />{c.name}
      </button>
      <button className="star" aria-pressed={star} aria-label={`${star ? 'Tirar dos' : 'Pôr nos'} favoritos: ${c.name}`} onClick={onStar}><Star size={16} fill={star ? 'currentColor' : 'none'} /></button>
    </div>
  );
}

/** Portas, janelas e painéis numa lista só: primeiro os tipos básicos, depois os modelos. */
const ALL_OPENINGS = [
  ...(Object.keys(OPENINGS) as OpeningKind[]).map((k) => ({ kind: k, style: undefined as string | undefined, name: OPENINGS[k].name, tab: (OPENINGS[k].sill > 0 ? 'Janelas' : 'Portas') as Tab, tags: '' })),
  ...STYLES.map((s) => ({ kind: s.kind, style: styleKey(s) as string | undefined, name: s.name, tab: s.group as Tab, tags: s.tags ?? '' })),
];

/** Busca que já vem preenchida quando a pessoa chega pela busca de funções. */
export const preset = { q: '' };
/** Onde a pessoa estava no catálogo, para voltar ao mesmo lugar. */
const place = { group: 'Portas' as Tab, chip: '', q: '', top: 0 };
export function Catalog() {
  const replacing = useEditor((s) => s.replacing);
  const floor = useFloor();
  const wishing = useWishes((s) => s.on);
  const [group, setGroup] = useState<Tab>(() => { const i = floor.items.find((k) => k.id === replacing); return i ? itemDef(i.type).group : useEditor.getState().roofing ? 'telhado' : place.group; });
  const [q, setQ] = useState(() => preset.q || (replacing ? '' : place.q));
  useEffect(() => { preset.q = ''; }, []);
  const [stars, setStars] = useState(() => loadList('favoritos'));
  const file = useRef<HTMLInputElement>(null);
  const view = useEditor((s) => s.view);
  const close = () => useEditor.setState({ panel: null, replacing: null });
  const hold = useHold();
  const [chip, setChip] = useState(replacing ? '' : place.chip);
  const grid = useRef<HTMLDivElement>(null), root = useRef<HTMLElement>(null), spot = `${group}|${chip}|${q}`, last = useRef(spot);
  // Guarda aba, filtro e busca; ao mudar qualquer um, a lista volta para o começo.
  useLayoutEffect(() => {
    if (replacing) return;
    Object.assign(place, { group, chip, q });
    if (last.current !== spot) { last.current = spot; place.top = 0; }
    grid.current!.scrollTop = place.top;
  }, [spot]);
  useEffect(() => {
    root.current!.querySelectorAll('[role=tab][aria-selected=true], .chips [aria-pressed=true]').forEach((k) => { const box = k.parentElement!; box.scrollLeft = (k as HTMLElement).offsetLeft - box.offsetLeft - box.clientWidth / 2 + k.clientWidth / 2; });
    if (useEditor.getState().shopping === 'lugar' && useEditor.getState().panel === 'catalogo') useEditor.setState({ shopping: null });
    // Fechar sem escolher nada esquece a busca, para não abrir filtrado da próxima vez.
    return () => { if (!replacing && !useEditor.getState().shopping && place.q) Object.assign(place, { q: '', top: 0 }); };
  }, []);
  // Muita gente escreve cobogó como "cogobó" ou "cogogó".
  const find = plain(q.trim()).replace(/\bco[bg]o[bg]o/g, 'cobogo');
  // Cada palavra da busca precisa aparecer; "de", "e" e plurais simples não atrapalham.
  const words = find.split(/\s+/).filter((w, _, l) => w.length > 2 || l.length === 1).map((w) => (w.length > 4 ? w.replace(/([rzl])es$/, '$1').replace(/s$/, '') : w));
  const has = (...t: (string | undefined)[]) => { const s = plain(t.join(' ')); return words.every((w) => s.includes(w)); };
  const filters = group === 'telhado' ? ROOF_SETS : Object.keys(CHIPS[group] ?? {});
  const only = !find && chip ? new RegExp(CHIPS[group]?.[chip] ?? '') : null;
  const pass = (name: string) => !only || only.test(plain(name));
  const doors = replacing ? [] : ALL_OPENINGS.filter((o) => (find ? has(o.name, o.tab, o.tags) : group === o.tab && pass(o.name)));
  const vented = replacing || (!find && group !== 'Cobogó') ? [] : Object.entries(COBOGOS).filter(([, m]) => !find || has('parede inteira de cobogo elemento vazado', m.name));
  const tube = !replacing && (find ? has('poco canadense ponto de resfriamento canadense provencal tubo enterrado geotermico') : (group === 'Serviço' || group === 'Externo') && !chip);
  const roof = replacing ? [] : ROOF_KINDS.filter((k) => (find ? has(ROOF_EXTRAS[k].name, 'telhado', ROOF_EXTRAS[k].tags) : group === 'telhado' && (!chip || ROOF_EXTRAS[k].set === chip)));
  const onRoof = (k: RoofExtraKind) => { const r = useEditor.getState().project!.floors.at(-1)!.roof; if (r && !fitsKind(r, k)) { openRoof(); flash(wrongRoof(k)); } else openRoof(k); };
  const start = (v: Partial<ReturnType<typeof useEditor.getState>>) => useEditor.setState({ view: '2d', selection: null, panel: null, shopping: 'lugar', ...v });
  const list = group === 'favoritos' ? stars : group === 'recentes' ? loadList('recentes') : group === 'planta' ? [...new Set(floor.items.map((i) => i.type))] : null;
  const items = find ? CATALOG.filter((c) => has(c.name, c.group, c.tags)) : list ? list.flatMap((t) => CATALOG.find((c) => c.type === t) ?? []) : CATALOG.filter((c) => (c.group === group || c.also === group) && pass(c.name));
  // Nestas abas os itens vêm de vários ambientes: seguem a ordem dos filtros.
  if (!find && !chip && ['Iluminação', 'Pet', 'Escritório', 'Arte e ateliê', 'Oficina', 'Impressão 3D'].includes(group)) {
    const sets = Object.values(CHIPS[group]!).map((r) => new RegExp(r)), rank = new Map(items.map((c) => { const k = sets.findIndex((r) => r.test(plain(c.name))); return [c, k < 0 ? sets.length : k]; }));
    items.sort((a, b) => rank.get(a)! - rank.get(b)!);
  }
  const star = (t: string) => { const l = stars.includes(t) ? stars.filter((k) => k !== t) : [t, ...stars]; setStars(l); saveList('favoritos', l); };

  const own = async (f: File) => {
    try {
      const { sizeOf, toGlb } = await import('../editor/ownModel');
      const data = await toGlb(f), s = await sizeOf(data), id = uid(), name = f.name.replace(/\.\w+$/, '').slice(0, 40);
      await putBlob('modelos', { id, name, data, at: Date.now() });
      addItem('modelo', { asset: id, label: name, w: s.w, d: s.d, h: s.h });
    } catch { flash('Não consegui abrir este modelo. Use um arquivo GLB, OBJ ou STL.'); }
  };
  return (
    <section ref={root} className="panel catalog" aria-label="Catálogo">
      <div className="search"><Search size={17} /><input type="search" placeholder={replacing ? 'Trocar por...' : 'Buscar item'} aria-label="Buscar item" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn icon" aria-label="Fechar catálogo" onClick={close}><X size={18} /></button></div>
      {!find && <div className="tabs" role="tablist">
        {TABS.filter((g) => !(replacing && (g === 'telhado' || OPENING_TABS.includes(g)))).map((g) => <button key={g} role="tab" aria-selected={g === group} onClick={() => { setGroup(g); setChip(''); }}>{SPECIAL[g as keyof typeof SPECIAL] ?? g}</button>)}
      </div>}
      {!find && filters.length > 0 && <div className="chips" role="group" aria-label="Filtrar">{filters.map((k) => <button key={k} aria-pressed={chip === k} onClick={() => setChip(chip === k ? '' : k)}>{k}</button>)}</div>}
      <div className="grid" ref={grid} key={group + chip} {...hold.on} style={hold.seen ? { overflow: 'hidden' } : undefined} onScroll={(e) => { if (!replacing) place.top = e.currentTarget.scrollTop; }}>
        {group === 'Decoração' && !find && !chip && !replacing && <Wishes tile={(t) => { const c = CATALOG.find((k) => k.type === t); return c && <Tile key={t} c={c} star={stars.includes(t)} onStar={() => star(t)} />; }} />}
        {vented.length > 0 && <><h3>Parede inteira</h3>{vented.map(([k, m]) => <button key={k} data-peek={`cobogo|${k}`} onClick={() => start({ tool: 'abertura', cobogo: k, openingStyle: undefined })}><span className="thumb"><CobogoIcon model={k} /></span>Parede de cobogó {m.name.toLowerCase()}</button>)}{!find && <h3>Só um trecho</h3>}</>}
        {tube && <button className="feature" onClick={() => start({ tool: 'linha', lineKind: 'canadense' })}><span className="thumb" style={{ color: LINES.canadense.color }}><Wind size={44} strokeWidth={1.4} /></span>Ponto de resfriamento canadense (com o tubo)</button>}
        {roof.map((k) => <button key={k} data-peek={`telhado|${k}`} onClick={() => onRoof(k)}><RoofThumb kind={k} />{roofLabel(k)}{find ? ' (telhado)' : ''}</button>)}
        {doors.map((o) => (
          <button key={o.style ?? o.kind} data-peek={`abertura|${o.kind}|${o.style ?? ''}`} onClick={() => start({ tool: 'abertura', openingKind: o.kind, openingStyle: o.style, cobogo: undefined })}>
            <OpeningThumb kind={o.kind} style={o.style} />{o.name}
          </button>
        ))}
        {items.map((c) => <Tile key={c.type} c={c} star={stars.includes(c.type)} onStar={() => star(c.type)} />)}
        {(group === 'Decoração' || find === 'modelo') && <button onClick={() => file.current!.click()}><Box size={44} strokeWidth={1.2} />Trazer meu modelo 3D (GLB, OBJ ou STL)</button>}
        {!doors.length && !items.length && !vented.length && !tube && !roof.length && <p className="quiet">{find ? `Nada encontrado para “${q}”.` : group === 'favoritos' ? 'Toque na estrela de um item para guardar aqui.' : 'Nenhum item aqui ainda.'}</p>}
        {find && wishing && !replacing && !doors.length && !items.length && !vented.length && !tube && !roof.length && <button className="feature" onClick={() => { useWishes.setState({ draft: q.trim().slice(0, 200) }); setGroup('Decoração'); setChip(''); setQ(''); }}><Sparkles size={44} strokeWidth={1.2} />Pedir “{q.trim()}” na caixa de desejos</button>}
      </div>
      {hold.fresh && <p className="quiet holdtip">Segure um item para ver grande em 3D.</p>}
      {hold.seen && <ItemView key={hold.seen.dataset.peek} from={hold.seen} swap={!!replacing} onClose={hold.close} />}
      <input ref={file} type="file" accept=".glb,.obj,.stl,model/gltf-binary,model/obj,model/stl" aria-label="Modelo 3D" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void own(f); }} />
      {view === '3d' && (doors.length > 0 || vented.length > 0) && <p className="quiet">Portas, janelas e cobogós são colocados na planta 2D.</p>}
    </section>
  );
}
