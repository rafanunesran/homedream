/**
 * Política de privacidade. O mesmo texto aparece dentro do app (`ui/Privacy.tsx`) e na página pública
 * /privacidade, que o build gera (`vite.config.ts`). Mudou o que o app guarda ou envia? Mude aqui e a data.
 */

/** Quem responde pelos dados. Vazio até Rafael dizer que nome e e-mail podem ser públicos. */
export const CONTROLLER = { name: '', email: '' };
export const UPDATED = '30 de dezembro de 2026';

/** Texto é parágrafo; lista é lista. */
export interface Part { title: string; body: (string | string[])[] }

const ready = !!(CONTROLLER.name && CONTROLLER.email);
const contact = ready
  ? `${CONTROLLER.name} é responsável pelos dados tratados neste app. Fale com a gente pelo e-mail ${CONTROLLER.email}. Esse é também o canal para pedidos sobre dados pessoais.`
  : 'O nome e o e-mail do responsável pelos dados entram aqui antes de o app ser vendido nas lojas. Enquanto isso, você já pode ver, baixar e apagar seus dados dentro do app.';

export const POLICY: Part[] = [
  { title: 'Em poucas palavras', body: [[
    'Dá para usar o app sem conta. Assim, seus projetos ficam só no seu aparelho.',
    'Com conta, guardamos seu e-mail e seus projetos para abrir em outros aparelhos.',
    'Não há anúncios, não medimos o que você faz no app e não vendemos dados.',
    'Você baixa ou apaga tudo quando quiser, em “Privacidade e dados”.',
  ]] },
  { title: 'Quem é o responsável', body: [contact] },
  { title: 'Que dados usamos e para quê', body: [
    'Sem conta, nada do que você desenha é enviado para nós. Projetos, fotos do 3D, versões antigas, modelos 3D e preferências ficam guardados no seu aparelho.',
    'Com conta, usamos:',
    [
      'E-mail e senha, para você entrar. A senha é guardada pelo Google de forma embaralhada, e nós não conseguimos ler.',
      'Nome, e-mail e endereço da foto do perfil, se você entrar com o Google.',
      'Seus projetos: plantas, móveis, textos, imagens colocadas na planta e o que você escrever em campos livres, como cliente, endereço e tarefas. Servem para abrir seus projetos em outros aparelhos.',
      'Datas de criação da conta e do último acesso, endereço IP e tipo de navegador, para proteger a conta contra invasão.',
    ],
    'Com ou sem conta, a empresa que hospeda o site recebe seu endereço IP, a cidade aproximada e dados do navegador, para entregar as páginas e evitar ataques.',
    'A caixa de desejos, que só o dono do app usa, envia o texto do pedido para criar o objeto. Ela não aparece para os outros usuários.',
    'Se você escrever dados de outra pessoa em um projeto, como o nome de um cliente, use só o necessário e avise a pessoa.',
  ] },
  { title: 'Por que a lei permite', body: [[
    'Conta e projetos na nuvem: são necessários para entregar o serviço que você pediu (LGPD, art. 7º, V).',
    'Segurança do site e da conta: interesse legítimo de manter o serviço seguro (LGPD, art. 7º, IX).',
  ]] },
  { title: 'Com quem os dados são compartilhados', body: [
    'Só com as empresas que fazem o app funcionar:',
    [
      'Google (Firebase): guarda a conta e os projetos na nuvem.',
      'Vercel: hospeda o site e guarda os textos da caixa de desejos.',
    ],
    'Também podemos entregar dados quando uma lei ou ordem judicial obrigar.',
    'O link de compartilhar leva a planta dentro do próprio endereço. Quem recebe o link vê a planta e pode guardar uma cópia. Cliente, tarefas, preços e imagens não vão no link.',
  ] },
  { title: 'Dados fora do Brasil', body: [
    'A conta é processada pelo Google nos Estados Unidos. Os projetos e o site podem ficar nos Estados Unidos ou em outros países onde Google e Vercel têm servidores.',
    'O envio acontece enquanto você tiver conta, ou enquanto usar o site, e é necessário para entregar o serviço (LGPD, art. 33, IX).',
  ] },
  { title: 'Por quanto tempo guardamos', body: [[
    'Conta e projetos: até você apagar. O Google pode levar até 180 dias para tirar tudo das cópias de segurança.',
    'Endereços IP dos acessos à conta: algumas semanas, segundo o Google.',
    'Dados no aparelho: até você apagar o projeto, usar “Apagar tudo deste aparelho” ou limpar os dados do navegador.',
  ]] },
  { title: 'Seus direitos', body: [
    'A LGPD garante a você, entre outros direitos:',
    [
      'saber se tratamos seus dados e ver quais são;',
      'corrigir dados errados;',
      'baixar seus dados para levar a outro serviço;',
      'apagar seus dados e a conta;',
      'saber com quem os dados foram compartilhados;',
      'discordar de um uso que você ache errado.',
    ],
    `Para baixar ou apagar, abra o app e toque em “Privacidade e dados”. ${ready ? 'Para os outros pedidos, escreva para o e-mail acima. A resposta sai em até 15 dias.' : 'Para os outros pedidos, use o contato do responsável assim que ele estiver nesta página.'}`,
    'Você também pode reclamar à Agência Nacional de Proteção de Dados, em gov.br/anpd.',
  ] },
  { title: 'Crianças e adolescentes', body: [
    'A conta é para maiores de 18 anos. Menores podem usar o app sem conta, com a orientação de um responsável, e nesse caso os projetos não saem do aparelho.',
    'Se soubermos que uma criança criou uma conta, vamos apagar a conta e os dados.',
  ] },
  { title: 'Como protegemos', body: [
    'Os dados viajam com criptografia, e cada conta só abre os próprios projetos. Se houver um vazamento que possa prejudicar você, avisaremos você e a Agência Nacional de Proteção de Dados.',
    'Ao sair da conta em um aparelho emprestado, use “Apagar tudo deste aparelho”: sair da conta não apaga os projetos guardados ali.',
  ] },
  { title: 'Cookies', body: ['Não usamos cookies de anúncio nem de rastreamento. O app guarda no navegador apenas o que precisa para funcionar: seus projetos, suas preferências e o acesso à conta.'] },
  { title: 'Mudanças nesta política', body: ['Se algo importante mudar, a data no topo muda e avisamos dentro do app antes de a mudança valer.'] },
];

const ERASE: Part[] = [
  { title: 'Pelo app', body: [
    ['Entre na sua conta.', 'Em “Meus projetos”, toque em “Privacidade e dados”.', 'Toque em “Excluir minha conta” e confirme.'],
    'Você não precisa instalar nada: o site faz o mesmo, em qualquer navegador.',
  ] },
  { title: 'Sem abrir o app', body: [ready
    ? `Escreva para ${CONTROLLER.email}, do mesmo e-mail da conta, com o assunto “Excluir minha conta”. Fazemos em até 15 dias e avisamos você.`
    : 'O e-mail para este pedido entra aqui antes de o app ser vendido nas lojas.'] },
  { title: 'O que é apagado', body: [
    'A conta (e-mail, nome e senha) e todos os projetos na nuvem. Não guardamos nenhuma parte. O Google pode levar até 180 dias para tirar tudo das cópias de segurança.',
    'Os projetos guardados em outros aparelhos ficam neles até você apagar os dados do navegador ou usar “Apagar tudo deste aparelho”.',
  ] },
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const page = (title: string, parts: Part[], intro: string, foot: string) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Casa dos Sonhos</title>
<style>
body{margin:0;background:#edede4;color:#1d3a30;font:17px/1.55 Arial,sans-serif}
main{max-width:680px;margin:auto;padding:28px 20px 64px}
h1{font:400 42px/1.05 Georgia,serif;margin:18px 0 8px}h2{font-size:20px;margin:30px 0 6px}
p,ul{margin:0 0 12px}ul{padding-left:22px}li{margin-bottom:6px}a{color:#1f4f39}.quiet{color:#54665d}
</style>
</head>
<body><main>
<a href="/">Casa dos Sonhos</a>
<h1>${title}</h1>
<p class="quiet">${intro}</p>
${parts.map((s) => `<h2>${esc(s.title)}</h2>\n${s.body.map((b) => typeof b === 'string' ? `<p>${esc(b)}</p>` : `<ul>${b.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`).join('\n')}`).join('\n')}
<p>${foot}</p>
</main></body>
</html>
`;
/** Páginas públicas, sem JavaScript, para as lojas e para quem não tem o app. */
export const PAGES: Record<string, string> = {
  'privacidade.html': page('Política de privacidade', POLICY, `Atualizada em ${UPDATED}.`, '<a href="/excluir-conta">Como excluir a conta</a>'),
  'excluir-conta.html': page('Excluir a conta', ERASE, 'Como apagar sua conta do Casa dos Sonhos e os dados dela.', '<a href="/privacidade">Política de privacidade</a>'),
};
