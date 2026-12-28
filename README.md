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
| `src/style.css` | Cores e fonte, definidas em `:root` |

Um móvel novo é uma entrada em `src/model/catalog.ts`: as mesmas peças viram o símbolo da planta e o modelo 3D.
Os cômodos não são desenhados à parte: o app acha os contornos fechados pelas paredes e guarda só nome, piso e cor.

Um andar novo nasce das paredes do andar de baixo (`src/model/newFloor.ts`): contorno inteiro, só alguns cômodos, com recuo para varanda ou em branco. Móveis nunca são copiados.

## Firebase

A configuração em `src/storage/cloud.ts` é pública. O acesso aos dados é controlado por `firestore.rules`, que precisa ser publicado no console em Firestore Database > Regras. O endereço do site precisa estar em Authentication > Configurações > Domínios autorizados.

## Publicação

A Vercel publica a branch `main` a cada envio.

Para testar conta e nuvem sem tocar nos dados reais (o emulador pede Java 25; com Java 21 use `firebase-tools@14`): `npx firebase-tools emulators:start --project demo-homedream` e, em outro terminal, `VITE_EMULADOR=1 npm run dev`.
