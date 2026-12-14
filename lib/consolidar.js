/* ==========================================================================
   PAINEL DE MARCAS · leitura e consolidação das bases (Google Planilhas)
   Porte da versão publicada no Claude (referencia/artefato/painel_artefato_atual.html):
   mesmas SPECS e regras; só a leitura mudou (conector do Claude → API do Google).
   Todo texto vindo das planilhas sai daqui já escapado para HTML.
   ========================================================================== */
import { CONFIG, BASES, NOMES, SIGLAS, PAL } from './config.js';

/* ---------------- utilidades ---------------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const MESES_PT = {jan:1,fev:2,mar:3,abr:4,mai:5,jun:6,jul:7,ago:8,set:9,out:10,nov:11,dez:12};
const pad = n => String(n).padStart(2, '0');
export function hojeISO(){ const p = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); return p.slice(0,10); }
// "hoje" é fixado no começo de cada leitura (o servidor fica ligado por dias; os testes fixam uma data)
let HOJE_ISO = hojeISO();
function num(v){
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (typeof v === 'string') { const s = v.trim().replace(/[€R$\s%]/g, ''); if (/^-?[\d.]+(,\d+)?$/.test(s)) { const f = parseFloat(s.replace(/\./g, '').replace(',', '.')); return isFinite(f) ? f : null; } }
  return null;
}
function txtRaw(v, n = 90){ return v == null ? '' : String(v).trim().replace(/\s*\n\s*/g, ' ').slice(0, n); }
const txt = (v, n) => esc(txtRaw(v, n));
// número serial do Sheets (dias desde 30/12/1899) ou texto dd/mm/aaaa → 'AAAA-MM-DD'
function dataISO(v){
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`; }
  if (typeof v === 'string') { const m = v.trim().match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/); if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`; }
  return null;
}
function linkOk(v){ const s = String(v ?? '').trim(); return /^https:\/\//i.test(s) ? esc(s.slice(0, 300)) : ''; }
const qTab = t => `'${String(t).replace(/'/g, "''")}'`;
function colL(i){ let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
// "dados | atualizado dia 16/11" ou "dia 1611" → data (ano: o mais recente que não passa de hoje)
function corteDoNome(titulo){
  const m = String(titulo).match(/dia\s*(\d{1,2})\s*\/?\s*(\d{2})/i); if (!m) return null;
  let y = +HOJE_ISO.slice(0, 4); let s = `${y}-${pad(m[2])}-${pad(m[1])}`; if (s > HOJE_ISO) s = `${y-1}-${pad(m[2])}-${pad(m[1])}`; return s;
}
function dataTexto(a){   // "Atualizado no dia: 24 de novembro"
  const m = norm(a).match(/(\d{1,2})\s+de\s+([a-zç]+)/); if (!m) return null;
  const mes = MESES_PT[m[2].slice(0, 3)]; if (!mes) return null;
  let y = +HOJE_ISO.slice(0, 4); let s = `${y}-${pad(mes)}-${pad(m[1])}`; if (s > HOJE_ISO) s = `${y-1}-${pad(mes)}-${pad(m[1])}`; return s;
}
// ISO (UTC) → 'AAAA-MM-DDTHH:MM' no horário de São Paulo
function spLocal(iso){ try { const p = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date(iso)); const g = t => (p.find(x => x.type === t) || {}).value; return `${g('year')}-${g('month')}-${g('day')}T${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}`; } catch (e) { return null; } }

export class Falha extends Error { constructor(code, msg){ super(msg || code); this.code = code; } }

/* ---------------- leitura da grade ---------------- */
const F_TIT = ['sheets.properties.title'];
const F_GRADE = ['sheets.properties.title', 'sheets.data.startRow', 'sheets.data.startColumn', 'sheets.data.rowData.values.effectiveValue'];
function valor(cell){ const v = cell && cell.effectiveValue; if (!v) return null; if ('numberValue' in v) return v.numberValue; if ('stringValue' in v) return v.stringValue; if ('boolValue' in v) return v.boolValue; return null; }
// monta { "nome da aba": matriz } com as linhas e colunas nas posições reais
function grades(p){
  const out = {};
  ((p && p.sheets) || []).forEach(sh => {
    const t = sh.properties && sh.properties.title; const M = out[t] || (out[t] = []);
    (sh.data || []).forEach(d => {
      const r0 = d.startRow || 0, c0 = d.startColumn || 0;
      (d.rowData || []).forEach((row, i) => {
        const R = M[r0 + i] || (M[r0 + i] = []);
        ((row && row.values) || []).forEach((cell, j) => {
          const v = valor(cell); if (v !== null) R[c0 + j] = v;
          if (cell && cell.hyperlink) (R._h || (R._h = {}))[c0 + j] = cell.hyperlink;
        });
      });
    });
  });
  Object.values(out).forEach(M => { for (let i = 0; i < M.length; i++) if (!M[i]) M[i] = []; });
  return out;
}
function acharAba(titulos, regra){
  const ts = titulos.map(t => t.title);
  if (regra.igual) { const x = ts.find(t => norm(t) === norm(regra.igual)); if (x) return x; }
  if (regra.comeca) { const x = ts.find(t => norm(t).startsWith(norm(regra.comeca))); if (x) return x; }
  return null;
}

/* Lê uma base: 1) nomes das abas  2) cabeçalho + abas de meta  3) só as colunas usadas */
async function lerBase(b, spec, fonte){
  const tit = await fonte.planilha(b.sheet, { fields: F_TIT });
  const titulos = ((tit && tit.sheets) || []).map(s => ({ title: s.properties.title }));
  const aba = acharAba(titulos, spec.dados);
  if (!aba) throw new Falha('aba_nao_encontrada', `Não achei a aba de dados (${[spec.dados.igual, spec.dados.comeca && spec.dados.comeca + "…"].filter(Boolean).join(" ou ")}).`);
  const metas = (spec.metas || []).map(m => ({ ...m, aba: acharAba(titulos, m) }));
  const r2 = [`${qTab(aba)}!1:1`].concat(metas.filter(m => m.aba).map(m => `${qTab(m.aba)}!${m.faixa}`));
  const g2 = grades(await fonte.planilha(b.sheet, { includeGridData: true, ranges: r2, fields: F_GRADE }));
  const cab = ((g2[aba] || [])[0] || []).map(x => String(x ?? '').trim());
  const n = cab.length;
  // índices das colunas pedidas pelo nome do cabeçalho (n-ésima ocorrência quando o nome se repete)
  const idx = {};
  Object.entries(spec.cols).forEach(([k, def]) => {
    const [nome, occ] = Array.isArray(def) ? def : [def, 1];
    const nomes = Array.isArray(nome) ? nome : [nome];
    let pos = -1;
    for (const nm of nomes) { let c = 0; for (let i = 0; i < n; i++) if (norm(cab[i]) === norm(nm) && ++c === occ) { pos = i; break; } if (pos >= 0) break; }
    idx[k] = pos;
  });
  if (spec.depois) Object.entries(spec.depois).forEach(([k, [base, desloc]]) => { idx[k] = idx[base] >= 0 ? idx[base] + desloc : -1; });
  const faltando = (spec.obrig || []).filter(k => idx[k] < 0);
  if (faltando.length) throw new Falha('coluna_nao_encontrada', `Colunas não encontradas na aba "${esc(aba)}": ${faltando.map(k => esc([].concat(spec.cols[k])[0])).join(', ')}.`);
  // agrupa colunas vizinhas em faixas
  const usadas = [...new Set(Object.values(idx).filter(i => i >= 0))].sort((a, z) => a - z), faixas = [];
  usadas.forEach(i => { const f = faixas[faixas.length - 1]; if (f && i <= f[1] + 2) f[1] = i; else faixas.push([i, i]); });
  const fields = F_GRADE.concat(spec.hyper ? ['sheets.data.rowData.values.hyperlink'] : []);
  const g3 = grades(await fonte.planilha(b.sheet, { includeGridData: true,
    ranges: faixas.map(([a, z]) => `${qTab(aba)}!${colL(a)}2:${colL(z)}`), fields }));
  const M = g3[aba] || [];
  const linhas = [];
  for (let i = 1; i < M.length; i++) {
    const R = M[i]; if (!R) continue;
    const o = {}; Object.entries(idx).forEach(([k, j]) => { o[k] = j >= 0 ? R[j] : undefined; if (j >= 0 && R._h && R._h[j]) o[k + '_link'] = R._h[j]; });
    linhas.push(o);
  }
  const metaGr = {}; metas.forEach(m => { metaGr[m.chave] = { aba: m.aba, M: m.aba ? (g2[m.aba] || []) : null }; });
  return { aba, linhas, metas: metaGr };
}

async function lerDrive(b, fonte){
  try { const iso = await fonte.modificadoEm(b.sheet); return iso ? spLocal(iso) : null; }
  catch (e) { return null; }
}

/* ---------------- consolidação (mesmas regras do consolidar_bases.py) ---------------- */
function novaColeta(){ return { rows: [], metas: [], issues: [], contas: [] }; }
// mesma grafia de rede em todas as bases (o Guaraná e o CTT escrevem "Youtube")
const PLATS = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook' };
const nomePlat = p => (p && PLATS[norm(p)]) || p;
function addRow(K, conta, data, o){
  if (!data || data > HOJE_ISO) return;
  const v = num(o.views), e = num(o.eng);
  // publicado = tem views OU interações (11/12/2026: no Guaraná, posts de imagem/carrossel do Instagram vêm só com engajamento, sem views)
  K.rows.push({ conta, data, plat: nomePlat(txt(o.plat, 30)) || '—', formato: txt(o.formato, 30) || '—', editoria: txt(o.editoria, 40) || '—',
    creator: txt(o.creator, 40), titulo: txt(o.titulo), _t: txtRaw(o.titulo, 25), link: linkOk(o.link),
    status: (v && v > 0) || (e && e > 0) ? 'publicado' : 'planejado', views: v || 0, eng: e || 0,
    vorg: num(o.vorg), eorg: num(o.eorg), vpago: num(o.vpago), invest: num(o.invest), impr: num(o.impr), seg: num(o.seg),
    ...(o.tam !== undefined ? { tam: txt(o.tam, 6).toUpperCase() } : {}) });
}
const ultimoPub = (K, conta) => { const ds = K.rows.filter(r => r.conta === conta && r.status === 'publicado').map(r => r.data); return ds.length ? ds.sort().pop() : null; };
const kpi = (nome, meta, atingido, fonte, meta_base = null) => ({ nome, meta, atingido, fonte, meta_base });
function tabMetaProjeto(M){
  const itens = []; let atualizado = null;
  (M || []).forEach(r => {
    if (!r || !r.length) return; const a = txtRaw(r[0], 80);
    if (norm(a).startsWith('atualizado no dia')) atualizado = dataTexto(a);
    else if (num(r[1]) != null && num(r[2]) != null && a && a !== 'TOTAL') itens.push([a, num(r[1]), num(r[2])]);
  });
  return { itens, atualizado };
}
const baseUrl = b => `https://docs.google.com/spreadsheets/d/${b.sheet}/edit${b.gid ? `?gid=${b.gid}#gid=${b.gid}` : ''}`;

export const SPECS = {
  bic: {
    dados: { igual: 'BASE' }, metas: [{ chave: 'meta', igual: 'META', faixa: 'A1:K30' }], obrig: ['data', 'views'],
    cols: { data: 'Data', plat: 'Plataforma', formato: 'Formato Criativo', campanha: 'Campanha', creator: 'Creator Nome', titulo: 'Titulo/Legenda',
      link: 'Link', views: 'Views Totais', eng: 'Engajamento Total', vorg: 'Views Orgânicas', eorg: 'Engajamento Orgânico', vmid: 'Views Mídia', invest: 'Investimento (R$)' },
    consolidar(K, L, b){
      let semdata = 0;
      L.linhas.forEach(o => {
        const d = dataISO(o.data);
        if (!d) { if (num(o.views)) semdata++; return; }
        const vpago = num(o.vmid) != null ? num(o.vmid) : (num(o.vorg) != null && num(o.views) != null ? num(o.views) - num(o.vorg) : null);
        addRow(K, 'bic', d, { plat: o.plat, formato: o.formato, editoria: o.campanha, creator: o.creator, titulo: o.titulo, link: o.link,
          views: o.views, eng: o.eng, vorg: o.vorg, eorg: o.eorg, vpago, invest: o.invest });
      });
      if (semdata) K.issues.push({ conta: 'bic', nivel: 'médio', texto: `${semdata} linha(s) com views mas sem data válida na aba BASE.` });
      // META: blocos TOTAL / YouTube / Instagram / TikTok, cada um com Orgânico e Pago logo abaixo
      const M = L.metas.meta.M || [];
      let ano = 2026, cab = -1;
      M.forEach((r, i) => { r.forEach(x => { const m = String(x ?? '').match(/(20\d{2})/); if (m && /proje/i.test(String(x))) ano = +m[1]; });
        if (cab < 0 && r.some(x => MESES_PT[norm(x).slice(0, 3)] && norm(x).length >= 4)) cab = i; });
      const colMes = {}; if (cab >= 0) M[cab].forEach((x, j) => { const k = MESES_PT[norm(x).slice(0, 3)]; if (k && norm(x).length >= 4) colMes[j] = `${ano}-${pad(k)}`; });
      const blocos = [['Todas', 'total'], ['YouTube', 'youtube'], ['Instagram', 'instagram'], ['TikTok', 'tiktok']];
      blocos.forEach(([plat, rot]) => {
        const i0 = M.findIndex(r => norm(r[0]) === rot); if (i0 < 0) return;
        ['views', 'vorg', 'vpago'].forEach((metr, k) => { const r = M[i0 + k] || []; Object.entries(colMes).forEach(([j, mes]) => { const v = num(r[j]); if (v != null) K.metas.push({ conta: 'bic', mes, plat, metrica: metr, valor: v }); }); });
      });
      K.contas.push({ id: 'bic', moeda: 'BRL', redes: 'YouTube · Instagram · TikTok', tipo_meta: 'mensal', kpi_nome: 'Views', corte: ultimoPub(K, 'bic'),
        periodo: 'Temporada mai–dez/26', fonte: 'Base de Dados BIC (Google) · BASE e META',
        nota: 'YouTube atualizado todo dia pelo script (views, mídia x orgânico). Instagram e TikTok preenchidos pelo time. Views de mídia: coluna "Views Mídia" ou, quando vazia, views totais menos orgânicas.' });
    }
  },
  fula: specPT('fula'), os: specPT('os'),
  ctt: {
    dados: { igual: 'Base de Dados' }, metas: [{ chave: 'meta', comeca: 'Meta Banco CTT', faixa: 'A1:E14' }], obrig: ['data', 'views'],
    cols: { data: 'Data', plat: 'Plataforma', formato: 'Formato da campanha', editoria: 'Editoria', campanha: 'Nome da Campanha', creator: [['Creator', 'Nome Influenciador Principal'], 1],
      titulo: 'Legenda/Caption', link: 'Link do Post', views: 'Visualizações Totais', eng: 'Engajamento Total', invest: 'Investimento de mídia', seg: 'Novos Seguidores' },
    consolidar(K, L){
      // 11/12/2026: no CTT só entra TikTok (a base tem vídeos de YouTube em jul–ago/26, que ficam de fora)
      L.linhas.filter(o => norm(o.plat) === 'tiktok').forEach(o => addRow(K, 'ctt', dataISO(o.data), { plat: o.plat, formato: o.formato || 'Vídeo', editoria: o.editoria || o.campanha, creator: o.creator,
        titulo: o.titulo, link: o.link, views: o.views, eng: o.eng, invest: o.invest, seg: o.seg }));
      const { itens, atualizado } = tabMetaProjeto(L.metas.meta.M);
      const d = Object.fromEntries(itens.map(([a, m, at]) => [a, [m, at]])), k = [];
      [['Visualizações', 'Visualizações'], ['Engajamento', 'Engajamento'], ['Seguidores', 'Seguidores']].forEach(([nome, ch]) => {
        const base = d[`${ch} (Base)`], sup = d[`${ch} (Superação)`]; if (sup) k.push(kpi(nome, sup[0], sup[1], 'aba', base ? base[0] : null)); });
      CONFIG.ctt_meses.forEach(mes => Object.entries(CONFIG.ctt_mensal).forEach(([metrica, valor]) => K.metas.push({ conta: 'ctt', mes, plat: 'Todas', metrica, valor })));
      const cm = CONFIG.ctt_mensal;
            K.contas.push({ id: 'ctt', moeda: 'EUR', redes: 'TikTok',
        meta_plat: 'TikTok', tipo_meta: 'mensal', kpi_nome: 'Views', corte: ultimoPub(K, 'ctt'),
        projeto: { ini: CONFIG.ctt_periodo.ini, fim: CONFIG.ctt_periodo.fim, atualizado, kpis: k },
        periodo: 'Metas de superação jan/26–jan/27 · mensais e do período', fonte: `Base de Dados | Banco CTT · ${esc(L.aba)} e ${esc(L.metas.meta.aba || 'Meta Banco CTT')}`,
        nota: `Metas mensais de superação: ${cm.views.toLocaleString('pt-BR')} views, ${cm.eng.toLocaleString('pt-BR')} de engajamento, ${cm.seg} seguidores e taxa de ${(cm.taxa * 100).toLocaleString('pt-BR')}%. O painel considera só o TikTok (os vídeos de YouTube da base ficam de fora). A taxa é comparada direto com a meta (não depende do dia do mês). Metas do período (jan/26–jan/27): atingido da aba de meta.` });
      const somaV = K.rows.filter(r => r.conta === 'ctt' && r.plat === 'TikTok' && r.data.startsWith('2026')).reduce((a, r) => a + r.views, 0);
      if (k.length && k[0].atingido && Math.abs(somaV - k[0].atingido) / k[0].atingido > 0.02)
        K.issues.push({ conta: 'ctt', nivel: 'baixo', texto: `Atingido de views na aba de meta (${Math.round(k[0].atingido).toLocaleString('pt-BR')}) difere da soma do TikTok na base em 2026 (${Math.round(somaV).toLocaleString('pt-BR')}). O painel usa o da aba.` });
    }
  },
  freeport: {
    dados: { igual: 'Base de Dados' }, obrig: ['data', 'views'],
    cols: { data: 'Data', plat: 'Plataforma', formato: 'Propriedade', editoria: 'Editoria', creator: 'Nome Influenciador Principal', titulo: 'Legenda/Caption',
      link: 'Link do Post', views: 'Visualizações Totais', eng: 'Engajamento Total' },
    consolidar(K, L){
      L.linhas.forEach(o => addRow(K, 'freeport', dataISO(o.data), o));
      K.contas.push({ id: 'freeport', moeda: 'EUR', redes: 'Instagram', tipo_meta: 'nenhuma', kpi_nome: 'Views', corte: ultimoPub(K, 'freeport'),
        periodo: 'Projeto set/26–fev/27 · sem metas (renovação a definir)', fonte: `Base de Dados | Via Outlet · ${esc(L.aba)}`, nota: 'Sem metas (projeto com 2 meses). 100% orgânico, sem mídia.' });
    }
  },
  brit: {
    dados: { comeca: 'Base de Dados' }, metas: [{ chave: 'meta', comeca: 'Metas | Brit', faixa: 'A1:J30' }], obrig: ['data', 'views'],
    cols: { data: 'Data', formato: 'Tipo de Post', editoria: 'Editoria', creator: 'Creator', titulo: 'Legenda/Caption', link: 'Link do Post', codigo: 'Codigo do Post',
      views: 'Visualizações Totais', eng: 'Engajamento Total', vorg: 'Visualizações Orgânicas', eorg: 'Engajamento Orgânico', seg: 'Novos Seguidores' },
    consolidar(K, L){
      L.linhas.forEach(o => { const cod = txtRaw(o.codigo, 20); const link = linkOk(o.link) ? o.link : (/^[\w-]{11}$/.test(cod) ? `https://www.youtube.com/watch?v=${cod}` : '');
        addRow(K, 'brit', dataISO(o.data), { ...o, plat: 'YouTube', link }); });
      // 11/12/2026 (pedido da usuária): atingido = o que os conteúdos de 2025 e 2026 renderam em 2026,
      // tabela "Metas Anuais 2026 (Resultados 2025+2026)" nas colunas G:J da aba de metas. Sem ela, usa a de A:D (só conteúdos de 2026).
      const M = L.metas.meta.M || [];
      let tab = tabMetaProjeto(M.map(r => (r || []).slice(6)));
      const com2025 = tab.itens.length > 0;
      if (!com2025) {
        tab = tabMetaProjeto(M);
        if (tab.itens.length) K.issues.push({ conta: 'brit', nivel: 'médio', texto: 'Não achei a tabela "Resultados 2025+2026" na aba de metas (colunas G a J): o painel está usando só os conteúdos publicados em 2026.' });
      }
      const { itens, atualizado } = tab;
      const k = itens.map(([a, m, at]) => kpi(esc(a.replace('Engajamento orgânico', 'Eng. orgânico')), m, at, 'aba'));
      K.contas.push({ id: 'brit', moeda: 'BRL', redes: 'YouTube', tipo_meta: 'projeto', kpi_nome: k[0] ? k[0].nome : 'Views', corte: ultimoPub(K, 'brit'),
        projeto: { ini: CONFIG.brit_periodo.ini, fim: CONFIG.brit_periodo.fim, atualizado, kpis: k,
          obs: com2025 ? 'O atingido soma tudo o que foi gerado em 2026: as views e o engajamento que os conteúdos publicados em 2025 continuaram rendendo ao longo de 2026, mais os resultados dos conteúdos publicados em 2026. Inclui mídia e orgânico.' : 'O atingido considera só os resultados dos conteúdos publicados em 2026.' },
        periodo: 'Metas jan–dez/26 (gerais e orgânicas)', fonte: `Base de Dados | Britânia · ${esc(L.aba)} e Metas`,
        nota: (com2025 ? 'Atingido = resultados em 2026 dos conteúdos de 2025 e 2026 (mídia e orgânico), da tabela "Resultados 2025+2026" da aba de metas.' : 'Atingido = só conteúdos publicados em 2026 (aba de metas).') + ' Views/curtidas/comentários dos vídeos atualizados todo dia pelo script. Quando falta o link, ele é montado pelo código do vídeo.' });
    }
  },
  est: {
    dados: { comeca: 'Base de Dados' }, metas: [{ chave: 'meta', comeca: 'Meta | Est', faixa: 'A1:E10' }], obrig: ['data', 'views'],
    cols: { data: 'Data', formato: 'Tipo de Post', editoria: 'Editoria', creator: 'Nome Influenciador Principal', titulo: 'Legenda/Caption', link: 'Link do Post',
      views: 'Visualizações', eng: 'Engajamento', vorg: 'Visualizações Orgânicas', eorg: 'Engajamento Orgânico', seg: 'Inscritos' },
    consolidar(K, L){
      L.linhas.forEach(o => addRow(K, 'est', dataISO(o.data), { ...o, plat: 'YouTube' }));
      const { itens, atualizado } = tabMetaProjeto(L.metas.meta.M);
      const k = itens.map(([a, m, at]) => kpi(esc(({ 'Visualizações': 'Views orgânicas', 'Interações': 'Engajamento orgânico' })   // 11/12/2026: "engajamento" no lugar de "interações" (pedido da usuária)
[a] || a + ' org.'), m, at, 'aba'));
      K.contas.push({ id: 'est', moeda: 'BRL', redes: 'YouTube', tipo_meta: 'projeto', kpi_nome: k[0] ? k[0].nome : 'Views', corte: ultimoPub(K, 'est'),
        projeto: { ini: CONFIG.est_periodo.ini, fim: CONFIG.est_periodo.fim, atualizado, kpis: k },
        periodo: 'Metas orgânicas mai/26–abr/27', fonte: `Base de Dados | Estácio · ${esc(L.aba)} e Meta`,
        nota: 'Só metas orgânicas (o cliente não compartilha mídia). Views dos vídeos atualizadas todo dia pelo script, a partir dos links.' });
    }
  },
  shark: {
    dados: { comeca: 'VÍDEOS' }, metas: [{ chave: 'meta', comeca: 'META', faixa: 'A1:H13' }], obrig: ['data', 'status', 'views'], hyper: true,
    cols: { data: 'Data de publicação', titulo: 'Título', formato: 'Formato', status: 'Status', video: 'Vídeo', views: 'Visualizações',
      impr: [['Impressões Miniatura', 'Impressões Miniaturas', 'Impressões'], 1], impr_anun: [['Impressões Anúncios', 'Impressões Anúncio'], 1], eng: 'Engajamento', seg: 'Inscritos' },
    consolidar(K, L){
      let futuros = 0;
      L.linhas.forEach(o => {
        if (txtRaw(o.status) !== 'Publicado') return;
        const d = dataISO(o.data);
        if (d && d > HOJE_ISO) { futuros++; return; }
        addRow(K, 'shark', d, { plat: 'YouTube', formato: o.formato, editoria: o.formato, creator: '', titulo: o.titulo, link: o.video_link || o.video,
          views: o.views, eng: o.eng, impr: (num(o.impr) != null || num(o.impr_anun) != null) ? (num(o.impr) || 0) + (num(o.impr_anun) || 0) : null, seg: o.seg });
      });
      if (futuros) K.issues.push({ conta: 'shark', nivel: 'médio', texto: `${futuros} vídeo(s) com status 'Publicado' e data futura. Ficaram fora do realizado.` });
      const lin = K.rows.filter(r => r.conta === 'shark' && r.formato === esc(CONFIG.shark.formato_linear) && r.data >= CONFIG.shark.ini).reduce((a, r) => a + (r.impr || 0), 0);
      const M = L.metas.meta.M || []; let metaSh = null, atAba = null;
      M.forEach(r => { if (r && txtRaw(r[4]) === 'Impressions VODs' && num(r[5]) != null) { metaSh = num(r[5]); atAba = num(r[6]); } });
      if (atAba && Math.abs(lin - atAba) / atAba > 0.02)
        K.issues.push({ conta: 'shark', nivel: 'baixo', texto: `Impressões dos episódios lineares somadas da base (${Math.round(lin).toLocaleString('pt-BR')}) diferem do atingido da aba de meta (${Math.round(atAba).toLocaleString('pt-BR')}). O painel usa a soma da base.` });
      const corte = corteDoNome(L.aba);
      K.contas.push({ id: 'shark', moeda: 'BRL', redes: 'YouTube', tipo_meta: 'projeto', kpi_nome: 'Impressões (eps lineares)', corte: corte || ultimoPub(K, 'shark'),
        projeto: { ini: CONFIG.shark.ini, fim: CONFIG.shark.fim, atualizado: corte, kpis: [kpi('Impressões lineares', metaSh || CONFIG.shark.meta_padrao, lin, 'base')] },
        periodo: 'Temporada set–nov/26 · meta só dos episódios lineares', fonte: `SharkTank | Base de Dados · ${esc(L.aba)} e META`,
        nota: "Meta de 55 mi de impressões vale só para os episódios lineares (formato 'Shark Tank Linear'). Impressões = Impressões Miniatura + Impressões Anúncios. Valores totais, sem divisão de orgânico." });
    }
  },
  gua: {
    dados: { igual: 'BASE' }, obrig: ['data', 'views'],
    cols: { data: 'Data', plat: 'Plataforma/Rede', formato: 'Tipo de Post', editoria: 'Nome da Campanha', creator: 'Nome do Influenciador Principal', titulo: 'Legenda/Caption',
      link: 'Link do Post', views: 'Visualizações Totais', eng: 'Engajamento Total', vorg: 'Visualizações Orgânicas', eorg: 'Engajamento Orgânico',
      tam: 'Tamanho do Influenciador' },
    consolidar(K, L){
      L.linhas.forEach(o => { const d = dataISO(o.data); if (!d || d < '2026-01-01') return; addRow(K, 'gua', d, o); });
      K.contas.push({ id: 'gua', moeda: 'BRL', redes: 'Instagram · TikTok · YouTube · X · Facebook', tipo_meta: 'nenhuma', kpi_nome: 'Views', corte: ultimoPub(K, 'gua'),
        periodo: 'Always on 2026 · metas por campanha', fonte: 'GUARANÁ // BASE POWER · BASE',
        nota: 'Metas por campanha (Guaraná Fibras, Carnaval, Copa feminina) ainda não estão na base. YouTube atualizado todo dia pelo script. Carrosséis e imagens não têm views: entram no painel com 0 views e com o engajamento normal.' });
      K.issues.push({ conta: 'gua', nivel: 'alto', texto: 'Sem meta registrada na base: o painel mostra realizado e comparativos, sem pacing.' });
    }
  },
};
function specPT(id){
  const cf = CONFIG[id], nome = NOMES[id];
  return {
    // 14/12/2026: a planilha da Oliveira da Serra passou a ter as abas "DADOS" e "META" (sem data no nome); a Fula segue com "dados | atualizado dia …"
    dados: { igual: 'DADOS', comeca: 'dados |' }, metas: [{ chave: 'meta', igual: 'META', comeca: 'meta | atualizado', faixa: 'A1:N40' }], obrig: ['data', 'views', 'vorg'],
    cols: { data: 'Data de publicação', ano: 'Ano', legenda: 'Legenda', tema: 'Tema de Vídeo', link: 'Link', creator: 'Creator', editoria: 'Editoria',
      views: 'Visualizações', eng: ['Engajamento', 1], vorg: 'Visualizações Orgânicas' },
    depois: { eorg: ['vorg', 1] },   // o engajamento orgânico vem logo depois das views orgânicas
    consolidar(K, L){
      L.linhas.forEach(o => {
        let d = dataISO(o.data); if (!d) return;
        const ano = num(o.ano); if (ano && Math.round(ano) !== +d.slice(0, 4)) d = `${Math.round(ano)}${d.slice(4)}`;
        addRow(K, id, d, { plat: 'TikTok', formato: 'Vídeo', editoria: o.editoria, creator: o.creator, titulo: o.tema || o.legenda, link: o.link, views: o.views, eng: o.eng, vorg: o.vorg, eorg: o.eorg });
      });
      const M = L.metas.meta.M || []; let vMes = null, eOld = null, eNew = null;
      M.forEach(r => { for (let j = 0; j < r.length - 3; j++) { const a = norm(r[j]), d3 = norm(r[j + 3]);
        if (a === 'awareness' && d3 === 'views mensal') vMes = num(r[j + 2]);
        if (a === 'engajamento' && d3 === 'interações mensal') { if (eOld == null) eOld = num(r[j + 2]); else eNew = num(r[j + 2]); } } });
      // meta mensal fixa no CONFIG (quando existe) vale para todos os meses e passa na frente da aba
      cf.meses.forEach(mes => {
        K.metas.push({ conta: id, mes, plat: 'Todas', metrica: 'views', valor: cf.meta_mes_views ?? vMes });
        K.metas.push({ conta: id, mes, plat: 'Todas', metrica: 'eng', valor: cf.meta_mes_eng ?? (eNew && mes >= cf.nova_desde ? eNew : eOld) });
      });
      const corte = corteDoNome(L.aba), cs = corte || ultimoPub(K, id) || HOJE_ISO;
      const noP = K.rows.filter(r => r.conta === id && r.data >= cf.ini && r.data <= cs);
      const pv = noP.reduce((a, r) => a + r.views, 0), pe = noP.reduce((a, r) => a + r.eng, 0);
      K.contas.push({ id, moeda: 'EUR', redes: 'TikTok', tipo_meta: 'mensal', kpi_nome: 'Views', invest_mes: cf.invest_mes, corte: corte || ultimoPub(K, id),
        projeto: { ini: cf.ini, fim: cf.fim, atualizado: cs, kpis: [kpi('Views', cf.meta_views, pv, 'base'), kpi('Engajamento', cf.meta_eng, pe, 'base')] },
        periodo: `Metas ${id === 'fula' ? 'ago' : 'set'}/26–mar/27 · mensais e do período`, fonte: `${nome} · Base de Dados · aba ${esc(L.aba.trim())}`,
        nota: (corte ? 'Corte pelo nome da aba de dados.' : 'Corte pelo último conteúdo publicado na base.') + ' Valores totais (mídia + orgânico), sem divisão.' });
    }
  };
}

/* ---------------- mensagens de erro (aparecem no card "Não foi possível ler") ---------------- */
function msgErro(e){
  if (e && e.message && e.code && e.code !== 'erro') return e.message;   // as Falhas já trazem texto pronto e escapado
  return 'Não foi possível ler esta base agora. Tente "Atualizar dados" em instantes.';
}

/* ---------------- leitura de todas as bases, em paralelo ----------------
   fonte: { planilha(id, opts), modificadoEm(id) }  (Google de verdade ou falsa, nos testes)
   hoje:  'AAAA-MM-DD' (padrão: hoje em São Paulo) */
export async function consolidarTudo({ fonte, hoje, bases = BASES } = {}){
  HOJE_ISO = hoje || hojeISO();
  const K = novaColeta(), falhas = [];
  await Promise.all(bases.map(async b => {
    try {
      const [L, mod] = await Promise.all([lerBase(b, SPECS[b.id], fonte), lerDrive(b, fonte)]);
      const k0 = K.contas.length, r0 = K.rows.length, m0 = K.metas.length, i0 = K.issues.length;
      try { SPECS[b.id].consolidar(K, L, b); }
      catch (e) {   // erro na consolidação de uma base não pode deixar dados pela metade
        K.contas.length = k0; K.rows.length = r0; K.metas.length = m0; K.issues.length = i0;
        throw new Falha('consolidacao', 'A base foi lida, mas o formato das abas mudou e não deu para montar os números.');
      }
      K.contas.slice(k0).forEach(c => { c.drive_mod = mod; c.base_url = baseUrl(b); });
    } catch (e) {
      falhas.push({ id: b.id, texto: msgErro(e) });
    }
  }));
  // as bases chegam em ordem aleatória; reordena por conta (sort estável: dentro de cada base fica a ordem da planilha)
  const ordem = bases.map(b => b.id);
  const pos = id => ordem.indexOf(id);
  K.rows.sort((a, z) => pos(a.conta) - pos(z.conta));
  K.metas.sort((a, z) => pos(a.conta) - pos(z.conta));
  K.issues.sort((a, z) => pos(a.conta) - pos(z.conta));
  // nomes, siglas, cores e ordem do documento de marcas
  K.contas.forEach(c => { c.nome = NOMES[c.id]; c.sigla = SIGLAS[c.id]; c.cor = PAL[c.id]; if (CONFIG.frescor && CONFIG.frescor[c.id]) c.frescor = CONFIG.frescor[c.id]; });
  K.contas.sort((a, z) => pos(a.id) - pos(z.id));
  // alertas gerais
  K.contas.forEach(c => {
    if (c.corte && (new Date(HOJE_ISO) - new Date(c.corte)) / 864e5 > CONFIG.alerta_base_parada_dias)
      K.issues.push({ conta: c.id, nivel: 'alto', texto: `Último conteúdo publicado na base é de ${c.corte.slice(8, 10)}/${c.corte.slice(5, 7)}. Se já houve publicações depois disso, elas ainda não foram lançadas.` });
    const sem = K.rows.filter(r => r.conta === c.id && r.status === 'publicado' && r.data >= CONFIG.alerta_sem_link_desde && !r.link);
    if (sem.length) K.issues.push({ conta: c.id, nivel: 'baixo', texto: `${sem.length} conteúdo(s) publicado(s) desde ${CONFIG.alerta_sem_link_desde.slice(5, 7)}/${CONFIG.alerta_sem_link_desde.slice(2, 4)} sem link na base (` +
      sem.slice(0, 4).map(r => `${r.data.slice(8)}/${r.data.slice(5, 7)} ${esc(r._t)}`).join(', ') + ').' });
  });
  falhas.sort((a, z) => pos(a.id) - pos(z.id));
  return {
    contas: K.contas,
    rows: K.rows.map(({ _t, ...r }) => r),   // _t é só para o texto dos alertas
    metas: K.metas, issues: K.issues, falhas,
    lidoEm: new Date().toISOString(),
  };
}
