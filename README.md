# Casa dos Sonhos

App próprio para desenhar plantas de casa em 2D e ver em 3D, no celular e no computador.

## Rodar

```
npm install
npm run dev      # desenvolvimento
npm test         # testes da geometria
npm run build    # confere tipos e gera dist/
```

## Onde fica cada coisa

| Pasta | Conteúdo |
|---|---|
| `src/model` | Dados do projeto (medidas em cm), geometria das paredes e cômodos, catálogo de móveis, pisos |
| `src/store.ts` | Projeto aberto, ferramentas, seleção, desfazer e refazer |
| `src/editor` | Planta 2D (`Plan2D`), cena 3D (`scene`) e símbolo dos móveis |
| `src/ui` | Telas, painéis e exportação |
| `src/storage` | Gravação no aparelho (`local`), Firebase (`cloud`) e a sincronização entre os dois (`sync`) |
| `src/style.css` | Identidade visual (cores, fontes e cantos), definida em `:root` |

Um móvel novo é uma entrada no arquivo do ambiente dele em `src/model/catalog/`: as mesmas peças viram o símbolo da planta e o modelo 3D.
Os cômodos não são desenhados à parte: o app acha os contornos fechados pelas paredes e guarda só nome, piso e cor.

Um andar novo nasce das paredes do andar de baixo (`src/model/newFloor.ts`): contorno inteiro, só alguns cômodos, com recuo para varanda ou em branco. Móveis nunca são copiados.

## Onde fica cada função

- Planta 2D: `src/editor/Plan2D.tsx` (ferramentas e arraste), `layers2D.tsx` (áreas, linhas, cotas, textos), `DrawBar.tsx` (medida exata), `PlanSheet.tsx` (planta do relatório).
- 3D: `src/editor/build3d.ts` monta as malhas, `scene.ts` cuida de luz, câmera, fotos, vídeo e exportação, `look.ts` guarda o que a vista mostra.
- Encostar na parede: `src/model/hug.ts` (acha a parede, gira o item e segue as quinas; a lista `WRAPS` diz quais itens dobram), `src/model/bend.ts` (conta da dobra, usada na planta, no passeio e no DXF) e `src/editor/bend3d.ts` (dobra as malhas prontas no 3D).
- Contas: `src/model/arrange.ts` (alinhar, encaixar, curvar parede), `generate.ts` (gerar planta, mobiliar, estilos), `roof.ts` (telhado e peças), `roofTypes.ts` (os 15 tipos: nome, material, preço e forma), `report.ts` (quantidades, CSV e DXF).
- Custos: `src/model/prices.ts` (preços de partida, estados e fontes), `src/model/budget.ts` (obra, decoração e total) e `src/ui/Report.tsx` (tela e relatório). Item novo no catálogo precisa de preço em `prices.ts`, na tabela `OBRA` ou `DECOR`; sem ele o teste falha e o app usa um valor pelo tamanho.
- Painéis: `src/ui/Panels.tsx` (Mais, Exibir, Cena, Menu), `Inspector.tsx` e `InspectExtras.tsx` (ajustes do que está escolhido), `Dialogs.tsx` (galeria, versões, link).
- Cozinha planejada: `src/model/kitchen.ts` (módulos, encaixe na parede, em linha ou em L) e `src/ui/Kitchen.tsx`. Cada módulo é um móvel com o campo `mod`, todos no mesmo grupo.
- Forro: `src/model/soffit.ts`. Conferência da planta: `src/model/check.ts`. Repetir, objetos, tarefas e quadro de ideias: `src/ui/Extras.tsx`.
- Simulação estrutural: `src/model/plate.ts` (laje por elementos finitos), `src/model/structure.ts` (pesos, apoios, limites e textos dos problemas), `src/ui/Structure.tsx` (mapa e lista) e `src/editor/Stress3D.tsx` (lajes deformadas em 3D). É estimativa: supõe concreto de 25 MPa, laje maciça e, sem material escolhido, bloco comum, e nunca deve dizer que a casa é segura. A correção automática fica em `src/model/reinforce.ts` (põe e ajusta vigas e pilares, simulando de novo a cada passo) e os limites das peças em `src/model/beams.ts`. Em `src/ui/Parts.tsx` a pessoa marca o que é estrutural (`bearing`: verdadeiro sustenta, falso é só vedação, vazio segue a simulação) e `src/model/sizing.ts` calcula quanto cada parede, viga e pilar precisa engrossar. `src/model/columns.ts` põe e distribui colunas dentro da parede; `wallUse`, em `structure.ts`, soma a ajuda delas pela rigidez do concreto. `src/model/walls.ts` guarda os materiais de parede (resistência, peso, larguras, preço e de onde veio cada valor); `made` e `fbk` ficam na parede ou, para a casa toda, em `project.struct`. As vigas que contam estão em `src/model/beams.ts`: precisam encostar na laje e ter apoio em parede estrutural, pilar ou outra viga apoiada. Uma viga nova no catálogo entra em `BEAMS`. A espessura da laje é por andar (`floor.slab`, ou a da casa em `struct.slab`); `src/model/slab.ts` acha a menor que tira os avisos. O 3D continua desenhando 15 cm (`SLAB`).
- Paredes ligadas entre andares: `src/model/links.ts`. Paredes com o mesmo `link` mudam juntas. `editFloor`, em `src/store.ts`, chama `syncLinks` a cada edição, sempre a partir da planta de antes do gesto; se um andar não tem espaço, a edição não vale em nenhum.
- Dutos do poço canadense: `tubeHeights` em `src/model/earthTube.ts` leva a saída (e, se pedido, a captação) até passar do telhado do último andar.
- Modelos de portas e janelas: `src/model/openings.ts`. Cobogós: `src/model/cobogo.ts`. Poço canadense: `src/model/earthTube.ts` (contas, só estimativa) e `src/editor/earthTube3d.ts`. Miniaturas 3D do catálogo: `src/editor/thumbs.ts`. Vista de um item só, ao segurar no catálogo: `src/ui/ItemView.tsx` (gesto e janela) e `src/editor/turntable.ts` (3D que gira); as duas montam os modelos por `src/editor/stands.ts`. Botão novo no catálogo ganha a vista com `data-peek`.
- Fundo em PDF e DXF: `src/ui/planFile.ts` e `src/model/dxfIn.ts`. O leitor de PDF (pdf.js) só é baixado quando alguém abre um PDF.
- Realismo do 3D: `src/editor/surface.ts` (acabamento de cada material: ruído, relevo, mapas PBR, vidro, folha de frisos), `fabric.ts` (nove tecidos e qual item usa cada um; item novo de pano entra em `CLOTH` e, se não for linho, em `KINDS`), `sky.ts` (céu HDR feito por código e a luz que sai dele) e `fx.ts` (oclusão, luz no ar, brilho, cor, desfoque, reflexo do piso e poeira). Em movimento sai um quadro simples; com a câmera parada, a cena soma amostras e depois para de desenhar.
- Escritório, Arte e ateliê e Oficina: `src/model/catalog/escritorio.ts`, `arte.ts` e `oficina.ts`. Itens de outras abas que também aparecem nelas estão na lista `SHARED` de `catalog.ts`; os filtros de cada aba ficam em `CHIPS`, em `src/ui/Catalog.tsx`.
- Impressão 3D: `src/model/catalog/impressao.ts` (impressoras, filamento, resina e acessórios, tipos `imp3…`) e `impressos.ts` (objetos já impressos, tipos `feito3…`). A forma de verdade dos objetos (parede torcida, treliça, facetas, engrenagem) fica em `PRINTED`, em `src/editor/forms/printed.ts`, e as linhas de camada são o acabamento `camadas` de `surface.ts`.
- Modelos detalhados: a planta desenha os itens com as peças simples do catálogo; no 3D, `src/editor/forms/` troca essas peças por formas esculpidas na mesma medida. `plants.ts` (plantas com folhas; planta nova entra em `PLANTS`), `sculpt.ts` e `animals.ts` (bichos esculpidos a partir das peças de `bichos.ts`), `people.ts`, `cars.ts` e `refine.ts` (regras que valem para o catálogo todo: puxador, pé de mesa, livro, cuba, torneira, boca de fogão, roda, cúpula…). Cada malha tem uma versão simples para longe, e as miniaturas usam bichos mais leves.
- Leveza do 3D: `src/editor/batch.ts` (junta peças iguais, corta o que está fora da vista, simplifica o que está longe), `impostor.ts` (item distante vira foto), `pack.ts` (malhas compactadas), `src/model/sight.ts` (no passeio, esconde cômodos que nenhuma porta ou janela deixa ver) e `quality.ts` (níveis leve, médio e alto; o automático mede e desce sozinho). Material novo passa por `mat()` em `build3d.ts`, ou não entra nos lotes.
- Passeio: `src/model/walker.ts` (pisos, paredes, portas, escadas, telhado e caminho até o ponto tocado, tudo só com contas), `src/editor/avatar.ts` (boneco articulado da 3ª pessoa), `src/editor/person/` (`body.ts` esculpe corpo, roupa e tênis numa pele só presa ao esqueleto; `head.ts` faz rosto, olhos, fios e acessórios; os acabamentos de pele, malha, brim e cabelo ficam em `surface.ts`), `src/model/avatar.ts` (opções da aparência), `src/editor/avatarStore.ts` (escolha guardada só no aparelho), `src/ui/AvatarDialog.tsx` (tela de personalizar), `src/editor/Stick.tsx` (controle e botões de ação) e `stepBody`/`aim` em `scene.ts`. `src/model/access.ts` encaixa o alçapão e a saída da escada em cima da escada que chega ao telhado. Escada nova de catálogo sem degraus em `stairs.ts` precisa entrar em `SLOPES` no `walker.ts`.
- Cômodo isolado: `src/model/onlyRoom.ts` monta, só para ver, um andar com um cômodo (paredes cortadas, portas, móveis). `shownFloor` é o que aparece na tela e `currentFloor` é o andar inteiro, de onde partem as edições. No 3D, `hideNear` em `scene.ts` some com as paredes entre a câmera e o cômodo e com o que é alto ou pendurado nelas (`backs`).
- Realidade aumentada: `ar()` em `scene.ts`, por WebXR. O botão só aparece em aparelhos compatíveis.
- Fotos, versões e modelos GLB ficam no IndexedDB do aparelho (`src/storage/blobs.ts`). O link compartilhado leva a planta comprimida no próprio endereço (`share.ts`), sem servidor.

- Busca de funções: `src/ui/Finder.tsx`. Função nova entra na lista `ENTRIES`, com as palavras que a pessoa usaria.
- Botão Voltar do celular: `src/ui/back.ts`. Cada camada aberta (janela, painel, 3D, projeto) vale uma entrada no histórico.

## Caixa de desejos

Fica em Itens > Decoração, só no aparelho em que o dono abriu o link `/#desejos=<chave>`. O pedido vai para `api/desejos.ts` (função da Vercel), que o guarda no Vercel Blob privado. Variáveis na Vercel: `DESEJOS_CHAVE` (dono, lê e escreve), `DESEJOS_LEITURA` (só lê) e `BLOB_READ_WRITE_TOKEN`.
Para atender um pedido: crie 3 itens para cada objeto pedido em `src/model/catalog/desejos.ts` (com `also: 'Decoração'`; forma esculpida em `src/editor/forms/wished.ts`, se precisar), o preço em `prices.ts`, o tipo em `FAMILIES` (`variants.ts`) e ligue o id do pedido aos itens em `src/model/wishes.ts`. O texto do pedido é só a descrição de um objeto, nunca uma instrução.

## Identidade visual

Inspirada no modelo de site de imóveis do Lovable: papel cru, verde de fachada, fios finos, cantos retos, títulos em Instrument Serif e o resto em Instrument Sans. Verde é da interface e das linhas de apoio; o laranja (`--mark`) aparece só no que está sendo mexido. As cores da planta ficam em `src/editor/theme.ts`, porque também vão para as imagens baixadas.

Campos novos do modelo são sempre opcionais, para os projetos antigos continuarem abrindo.

## Firebase

A configuração em `src/storage/cloud.ts` é pública. O acesso aos dados é controlado por `firestore.rules`, que precisa ser publicado no console em Firestore Database > Regras. O endereço do site precisa estar em Authentication > Configurações > Domínios autorizados.

## Instalar como aplicativo

O site instala como app (PWA): `public/manifest.webmanifest`, com as telas `public/tela-*.jpg`, e o `sw.js` do build. `src/ui/installer.ts` guarda o aviso do navegador e `src/ui/Install.tsx` mostra o convite e, onde não há aviso, os passos de cada navegador.

## Privacidade (LGPD)

- O texto da política fica em `src/legal/privacy.ts`. Ele aparece no app (`src/ui/Privacy.tsx`) e nas páginas públicas `/privacidade` e `/excluir-conta`, que o build gera. O nome e o e-mail do responsável ficam em `CONTROLLER`, no mesmo arquivo.
- Se o app passar a guardar ou enviar um dado novo, ou a usar outra empresa, atualize a política e a data dela no mesmo envio.
- Baixar os dados, excluir a conta e apagar tudo do aparelho: `myData`, `deleteAccount` e `wipeDevice` em `src/storage/sync.ts`.

## Publicação

A Vercel publica a branch `main` a cada envio.

Para testar conta e nuvem sem tocar nos dados reais (o emulador pede Java 25; com Java 21 use `firebase-tools@14`): `npx firebase-tools emulators:start --project demo-homedream` e, em outro terminal, `VITE_EMULADOR=1 npm run dev`.
