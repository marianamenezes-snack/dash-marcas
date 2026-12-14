/* Testes com planilhas falsas (seção 9 do CLAUDE.md).
   A fonte falsa imita a API do Google Sheets: devolve só as faixas pedidas,
   com datas como número serial e o hyperlink da célula no Shark. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consolidarTudo } from '../lib/consolidar.js';
import { BASES } from '../lib/config.js';
import { HOJE, fonteFalsa, planilhasFalsas, id } from './planilhas-falsas.js';

const rodar = (opts = {}) => consolidarTudo({ fonte: fonteFalsa(planilhasFalsas(), opts), hoje: HOJE });
const conta = (J, k) => J.contas.find(c => c.id === k);

/* ---------- testes ---------- */
test('lê as 9 bases sem falhas, na ordem da tabela', async () => {
  const J = await rodar();
  assert.deepEqual(J.falhas, []);
  assert.deepEqual(J.contas.map(c => c.id), BASES.map(b => b.id));
  J.contas.forEach(c => {
    assert.ok(c.nome && c.sigla && c.cor, c.id);
    assert.match(c.base_url, /^https:\/\/docs\.google\.com\/spreadsheets\/d\//);
    assert.equal(c.drive_mod, '2026-11-30T15:05');   // hora de São Paulo
  });
  assert.ok(!isNaN(Date.parse(J.lidoEm)));
  assert.ok(J.rows.every(r => !('_t' in r)));
});

test('Shark: impressões = miniatura + anúncios, só lineares desde 01/09, link do hyperlink, corte pelo nome da aba', async () => {
  const J = await rodar(), c = conta(J, 'shark');
  assert.equal(c.corte, '2026-11-30');
  assert.equal(c.projeto.kpis[0].atingido, 330);
  assert.equal(c.projeto.kpis[0].meta, 55000000);
  const ep1 = J.rows.find(r => r.conta === 'shark' && r.titulo === 'Episódio 1');
  assert.equal(ep1.link, 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
  assert.ok(!J.rows.some(r => r.titulo === 'Agendado' || r.titulo === 'Futuro'));
  assert.ok(J.issues.some(i => i.conta === 'shark' && /data futura/.test(i.texto)));
  assert.ok(J.issues.some(i => i.conta === 'shark' && /diferem do atingido/.test(i.texto)));
});

test('Shark: aceita o cabeçalho antigo "Impressões"', async () => {
  const P = planilhasFalsas(); const G = P[id('shark')]['VÍDEOS | atualizado dia 30/11'];
  G.linhas[0] = G.linhas[0].map(h => h === 'Impressões Miniatura' ? 'Impressões' : h === 'Impressões Anúncios' ? 'Outra' : h);
  const J = await consolidarTudo({ fonte: fonteFalsa(P), hoje: HOJE });
  assert.equal(conta(J, 'shark').projeto.kpis[0].atingido, 300);
});

test('Fula: 1º Engajamento, eng. orgânico logo após views orgânicas, ano corrigido, totais ignorados, metas do CONFIG na frente da aba', async () => {
  const J = await rodar(), c = conta(J, 'fula');
  assert.equal(c.corte, '2026-11-16');
  const [v, e] = c.projeto.kpis;
  assert.equal(v.atingido, 3500);    // 1000 + 2000 + 500 (20/11 fica depois do corte)
  assert.equal(e.atingido, 160);
  assert.equal(v.meta, 14048780);
  assert.equal(e.meta, 50824);
  const b = J.rows.find(r => r.conta === 'fula' && r.titulo === 'Legenda B');
  assert.equal(b.eorg, 40);
  assert.ok(J.rows.some(r => r.conta === 'fula' && r.data === '2026-11-12'));
  assert.ok(!J.rows.some(r => r.conta === 'fula' && r.views === 99999));
  const m = (mes, met) => J.metas.find(x => x.conta === 'fula' && x.mes === mes && x.metrica === met).valor;
  // a aba falsa tem 1.538.462 / 3.826 / 8.471; o CONFIG (07/12/2026) manda 2.341.463 views e 8.471 interações em todos os meses
  for (const mes of ['2026-08', '2026-09', '2026-10', '2026-12', '2027-03']) {
    assert.equal(m(mes, 'views'), 2341463, mes);
    assert.equal(m(mes, 'eng'), 8471, mes);
  }
  assert.equal(c.invest_mes, 1440);
});

test('Oliveira da Serra: ignora "meta popup", aceita "dia 2311"', async () => {
  const J = await rodar(), c = conta(J, 'os');
  assert.equal(c.corte, '2026-11-23');
  const m = (mes, met) => J.metas.find(x => x.conta === 'os' && x.mes === mes && x.metrica === met).valor;
  // a aba falsa tem 2.870 / 5.143; o CONFIG (07/12/2026) manda 1.153.846 views e 4.154 interações em todos os meses
  for (const mes of ['2026-09', '2026-10', '2026-11', '2026-12', '2027-03']) {
    assert.equal(m(mes, 'views'), 1153846, mes);
    assert.equal(m(mes, 'eng'), 4154, mes);
  }
  const P = c.projeto.kpis;
  assert.equal(P.find(k => /view/i.test(k.nome)).meta, 6923077);
  assert.equal(P.find(k => !/view/i.test(k.nome)).meta, 24923);
});

test('BIC: views de mídia pela coluna ou totais − orgânicas; metas por plataforma; alerta de linha sem data', async () => {
  const J = await rodar();
  const yt = J.rows.find(r => r.conta === 'bic' && r.plat === 'YouTube');
  assert.equal(yt.vpago, 600);
  assert.equal(yt.invest, 150.5);
  assert.equal(J.rows.find(r => r.conta === 'bic' && r.plat === 'Instagram').vpago, 0);
  assert.equal(J.rows.find(r => r.conta === 'bic' && r.titulo === 'Planejado').status, 'planejado');
  const m = (plat, met) => J.metas.find(x => x.conta === 'bic' && x.mes === '2026-11' && x.plat === plat && x.metrica === met).valor;
  assert.equal(m('Todas', 'views'), 3000);
  assert.equal(m('YouTube', 'vpago'), 1000);
  assert.ok(J.issues.some(i => i.conta === 'bic' && /sem data/.test(i.texto)));
});

test('CTT: metas do período da aba (superação + base), mensais do CONFIG, alerta de diferença', async () => {
  const J = await rodar(), c = conta(J, 'ctt');
  assert.equal(c.projeto.atualizado, '2026-11-24');
  assert.deepEqual(c.projeto.kpis.map(k => [k.nome, k.meta, k.atingido, k.meta_base]),
    [['Visualizações', 13500000, 12900000, 10000000], ['Engajamento', 41300, 68239, 30000], ['Seguidores', 3200, 2800, null]]);
  assert.equal(J.metas.filter(x => x.conta === 'ctt').length, 13 * 4);
  const r = J.rows.find(x => x.conta === 'ctt');
  assert.equal(r.formato, 'Vídeo');
  assert.equal(r.editoria, 'Campanha X');
  assert.ok(J.issues.some(i => i.conta === 'ctt' && /difere da soma/.test(i.texto)));
  assert.equal(c.meta_plat, 'TikTok');   // metas do CTT só com TikTok (11/12/2026)
  // CTT só TikTok: o vídeo de YouTube da base fica de fora; bolinha com faixas próprias (base mensal)
  assert.deepEqual([...new Set(J.rows.filter(x => x.conta === 'ctt').map(x => x.plat))], ['TikTok']);
  assert.deepEqual(c.frescor, [31, 40]);
});

test('Britânia e Estácio: atingido da aba, nomes ajustados, link montado pelo código', async () => {
  const J = await rodar();
  const b = conta(J, 'brit');
  // tabela "Resultados 2025+2026" (colunas G:J); linha sem atingido fica de fora
  assert.deepEqual(b.projeto.kpis.map(k => [k.nome, k.atingido]), [['View total', 30000000], ['Eng. orgânico', 9000]]);
  assert.equal(b.projeto.atualizado, '2026-11-21');
  assert.match(b.projeto.obs, /2025/);
  assert.equal(J.rows.find(r => r.conta === 'brit').link, 'https://www.youtube.com/watch?v=bbbbbbbbbbb');
  const e = conta(J, 'est');
  assert.deepEqual(e.projeto.kpis.map(k => [k.nome, k.meta, k.atingido]), [['Views orgânicas', 165840, 105273], ['Engajamento orgânico', 4992, 3000]]);
});

test('Guaraná: aba BASE exata, só 2026, sem meta (alerta alto)', async () => {
  const J = await rodar();
  const rs = J.rows.filter(r => r.conta === 'gua');
  assert.equal(rs.length, 2);
  // post de imagem do Instagram: sem views, com interações → conta como publicado (11/12/2026)
  const img = rs.find(r => r.titulo === 'Post só com engajamento');
  assert.equal(img.status, 'publicado');
  assert.equal(img.views, 0);
  assert.equal(img.eng, 500);
  // tamanho do influenciador (filtro do top 5 creators)
  assert.equal(rs.find(r => r.plat === 'TikTok').tam, 'G');
  assert.equal(conta(J, 'gua').tipo_meta, 'nenhuma');
  assert.ok(J.issues.some(i => i.conta === 'gua' && i.nivel === 'alto'));
});

test('segurança: texto das planilhas sai escapado e link só com https://', async () => {
  const J = await rodar();
  const r = J.rows.find(x => x.conta === 'gua');
  assert.ok(!/[<>"]/.test(r.titulo), r.titulo);
  assert.ok(r.titulo.includes('&lt;img'));
  assert.ok(!r.titulo.includes('\n'));
  assert.equal(r.link, '');
  assert.ok(J.issues.every(i => !/<(?!\/?b>)/.test(i.texto)));
});

test('alertas: base parada > 20 dias e publicados sem link desde 01/10', async () => {
  const J = await rodar();
  assert.ok(J.issues.some(i => i.conta === 'freeport' && i.nivel === 'alto' && /01\/10/.test(i.texto)));
  assert.ok(J.issues.some(i => i.conta === 'freeport' && /sem link na base \(01\/10 Look de outono\)/.test(i.texto)));
});

test('base sem acesso vira falha e não derruba as outras', async () => {
  const J = await rodar({ erros: { [id('bic')]: { code: 'sem_acesso', msg: 'A conta de serviço não tem acesso a esta planilha.' } } });
  assert.equal(J.contas.length, 8);
  assert.deepEqual(J.falhas, [{ id: 'bic', texto: 'A conta de serviço não tem acesso a esta planilha.' }]);
  assert.ok(!J.rows.some(r => r.conta === 'bic'));
});

test('Oliveira da Serra: aceita as abas novas "DADOS" e "META" (corte pelo último publicado)', async () => {
  const P = planilhasFalsas(); const O = P[id('os')];
  O['DADOS'] = O['dados | atualizado dia 2311']; delete O['dados | atualizado dia 2311'];
  O['META'] = O['meta | atualizado dia 20/11']; delete O['meta | atualizado dia 20/11'];
  const J = await consolidarTudo({ fonte: fonteFalsa(P), hoje: HOJE });
  assert.equal(J.falhas.length, 0);
  const c = conta(J, 'os');
  assert.equal(c.corte, '2026-11-02');
  assert.match(c.fonte, /aba DADOS/);
  assert.match(c.nota, /último conteúdo publicado/);
});

test('aba de dados não encontrada vira falha com o motivo', async () => {
  const P = planilhasFalsas(); const G = P[id('fula')];
  G['dados antigos'] = G['dados | atualizado dia 16/11']; delete G['dados | atualizado dia 16/11'];
  const J = await consolidarTudo({ fonte: fonteFalsa(P), hoje: HOJE });
  assert.equal(J.falhas.length, 1);
  assert.match(J.falhas[0].texto, /Não achei a aba de dados \(DADOS ou dados \|/);
});

test('coluna obrigatória faltando vira falha; coluna opcional faltando não', async () => {
  const P = planilhasFalsas();
  const C = P[id('ctt')]['Base de Dados'].linhas; C[0] = C[0].map(h => h === 'Visualizações Totais' ? 'Views' : h);
  const F = P[id('freeport')]['Base de Dados'].linhas; F[0] = F[0].map(h => h === 'Propriedade' ? 'Outra coisa' : h);
  const J = await consolidarTudo({ fonte: fonteFalsa(P), hoje: HOJE });
  assert.deepEqual(J.falhas.map(f => f.id), ['ctt']);
  assert.match(J.falhas[0].texto, /Colunas não encontradas.*Visualizações Totais/);
  assert.equal(J.rows.find(r => r.conta === 'freeport').formato, '—');
});

test('aba de meta ausente não derruba a base', async () => {
  const P = planilhasFalsas(); delete P[id('ctt')]['Meta Banco CTT | Superação']; delete P[id('fula')]['meta | atualizado dia 10/11'];
  const J = await consolidarTudo({ fonte: fonteFalsa(P), hoje: HOJE });
  assert.deepEqual(J.falhas, []);
  assert.deepEqual(conta(J, 'ctt').projeto.kpis, []);
});

test('pede só as colunas usadas, em faixas abertas a partir da linha 2', async () => {
  const f = fonteFalsa(planilhasFalsas());
  await consolidarTudo({ fonte: f, hoje: HOJE });
  const dados = f.chamadas.filter(c => c.id === id('freeport') && c.ranges.some(r => /!A2:/.test(r)));
  assert.equal(dados.length, 1);
  assert.deepEqual(dados[0].ranges, ["'Base de Dados'!A2:I"]);
});

test('todas as bases falhando devolve só falhas (página mostra os motivos)', async () => {
  const erros = Object.fromEntries(BASES.map(b => [b.sheet, { code: 'config', msg: 'Credenciais do Google não configuradas.' }]));
  const J = await consolidarTudo({ fonte: fonteFalsa({}, { erros }), hoje: HOJE });
  assert.equal(J.contas.length, 0);
  assert.equal(J.falhas.length, 9);
});
