/* Planilhas falsas com os cabeçalhos reais (usadas nos testes e na pré-visualização). */
import { BASES } from '../lib/config.js';

export const HOJE = '2026-12-01';

// 'AAAA-MM-DD' → número serial do Sheets
export const S = iso => (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;

/* ---------- fonte falsa ---------- */
const colN = s => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
function faixa(r){   // "'Aba'!A2:F" | "'Aba'!1:1" | "'Aba'!A1:K30"
  const m = r.match(/^'((?:[^']|'')*)'!(.*)$/); const aba = m[1].replace(/''/g, "'"), ref = m[2];
  let x;
  if ((x = ref.match(/^(\d+):(\d+)$/))) return { aba, r0: +x[1] - 1, r1: +x[2] - 1, c0: 0, c1: Infinity };
  x = ref.match(/^([A-Z]+)(\d+):([A-Z]+)(\d*)$/);
  return { aba, r0: +x[2] - 1, r1: x[4] ? +x[4] - 1 : Infinity, c0: colN(x[1]), c1: colN(x[3]) };
}
const celula = v => v == null || v === '' ? {} : { effectiveValue: typeof v === 'number' ? { numberValue: v } : { stringValue: String(v) } };

export function fonteFalsa(planilhas, { erros = {} } = {}){
  const chamadas = [];
  return {
    chamadas,
    async planilha(id, { ranges = [], includeGridData = false, fields = [] } = {}){
      chamadas.push({ id, ranges, fields });
      if (erros[id]) { const e = new Error(erros[id].msg); e.code = erros[id].code; throw e; }
      const P = planilhas[id]; if (!P) { const e = new Error('Planilha não encontrada.'); e.code = 'nao_encontrada'; throw e; }
      const abas = Object.keys(P);
      if (!includeGridData) return { sheets: abas.map(t => ({ properties: { title: t } })) };
      const porAba = {};
      ranges.forEach(r => {
        const f = faixa(r), G = P[f.aba]; if (!G) return;
        const linhas = [];
        for (let i = f.r0; i <= Math.min(f.r1, G.linhas.length - 1); i++) {
          const L = G.linhas[i] || [], vals = [];
          for (let j = f.c0; j <= Math.min(f.c1, L.length - 1); j++) {
            const c = celula(L[j]);
            const h = G.links && G.links[`${i},${j}`];
            if (h && fields.some(x => x.includes('hyperlink'))) c.hyperlink = h;
            vals.push(c);
          }
          linhas.push({ values: vals });
        }
        (porAba[f.aba] || (porAba[f.aba] = [])).push({ startRow: f.r0, startColumn: f.c0, rowData: linhas });
      });
      return { sheets: abas.map(t => ({ properties: { title: t }, data: porAba[t] || [] })) };
    },
    async modificadoEm(id){ return '2026-11-30T18:05:00.000Z'; },   // 15:05 em São Paulo
  };
}

/* ---------- planilhas falsas com os cabeçalhos reais ---------- */
export const id = k => BASES.find(b => b.id === k).sheet;
const metaPT = (views, engAntiga, engNova) => ({ linhas: [
  ['META'],
  ['', 'Awareness', 'meta', views, 'views mensal'],
  ['', 'Engajamento', 'meta', engAntiga, 'interações mensal'],
  [],
  ['Nova Projeção'],
  ['', 'Engajamento', 'meta', engNova, 'interações mensal'],
] });
const CAB_PT = ['Data de publicação', 'Ano', 'Tema de Vídeo', 'Legenda', 'Link', 'Creator', 'Editoria', 'Visualizações', 'Engajamento',
  'Visualizações Orgânicas', 'Engajamento', 'Visualizações Pagas', 'Engajamento'];

export function planilhasFalsas(){
  return {
    [id('shark')]: {
      'Resumo': { linhas: [['x']] },
      'VÍDEOS | atualizado dia 30/11': {
        linhas: [
          ['Mês', 'Data de publicação', 'Título', 'Formato', 'Status', 'Vídeo', 'Visualizações', 'Engajamento', 'Impressões Miniatura', 'Impressões Anúncios', 'Inscritos'],
          ['set', S('2026-09-10'), 'Episódio 1', 'Shark Tank Linear', 'Publicado', 'Clique aqui', 1000, 50, 100, 10, 5],
          ['out', S('2026-10-05'), 'Episódio 2', 'Shark Tank Linear', 'Publicado', 'Clique aqui', 2000, 80, 200, 20, 3],
          ['ago', S('2026-08-20'), 'Antes do período', 'Shark Tank Linear', 'Publicado', '', 500, 5, 999, 0, 0],
          ['out', S('2026-10-06'), 'Corte curto', 'Shark Tank Shorts', 'Publicado', '', 3000, 9, 5000, 0, 0],
          ['dez', S('2026-12-25'), 'Futuro', 'Shark Tank Linear', 'Publicado', '', 0, 0, 0, 0, 0],
          ['nov', S('2026-11-01'), 'Agendado', 'Shark Tank Linear', 'Agendado', '', 0, 0, 777, 0, 0],
        ],
        links: { '1,5': 'https://www.youtube.com/watch?v=aaaaaaaaaaa' },
      },
      'META | Shark': { linhas: [[], ['', '', '', '', 'Impressions VODs', 55000000, 500, '']] },
    },
    [id('fula')]: {
      'dados | atualizado dia 16/11': { linhas: [
        CAB_PT,
        ['', '', 'TOTAL', '', '', '', '', 99999, 9999, 999, 99, 0, 0],                          // linha 2: totais, sem data
        [S('2026-08-15'), 2026, 'Vídeo A', '', '', 'Ana', 'Receitas', 1000, 50, 600, 30, 400, 20],
        [S('2026-11-10'), 2026, '', 'Legenda B', 'https://www.tiktok.com/@fula/video/1', 'Bia', 'Dicas', 2000, 100, 1000, 40, 1000, 60],
        [S('2025-11-12'), 2026, 'Ano corrigido', '', '', 'Ana', 'Dicas', 500, 10, 500, 10, 0, 0],
        [S('2026-11-20'), 2026, 'Depois do corte', '', '', 'Ana', 'Dicas', 300, 3, 300, 3, 0, 0],
      ] },
      'meta | atualizado dia 10/11': metaPT(1538462, 3826, 8471),
    },
    [id('os')]: {
      'dados | atualizado dia 2311': { linhas: [CAB_PT, [S('2026-11-02'), 2026, 'Azeite', '', '', 'Rui', 'Receitas', 4000, 40, 4000, 40, 0, 0]] },
      'meta popup | em aprovação': metaPT(1, 1, 1),
      'meta | atualizado dia 20/11': metaPT(1153846, 2870, 5143),
    },
    [id('bic')]: {
      'BASE': { linhas: [
        ['Data', 'Plataforma', 'Formato Criativo', 'Campanha', 'Creator Nome', 'Titulo/Legenda', 'Link', 'Views Totais', 'Engajamento Total',
          'Views Orgânicas', 'Engajamento Orgânico', 'Views Mídia', 'Investimento (R$)'],
        [S('2026-11-05'), 'YouTube', 'Vídeo longo', 'PodBrilhar', 'Carla', 'Ep 10', 'https://youtu.be/x', 1000, 40, 400, 20, '', 150.5],
        [S('2026-11-06'), 'Instagram', 'Reels', 'PodBrilhar', 'Carla', 'Corte', '', 500, 25, 500, 25, 0, ''],
        ['', 'TikTok', 'Story', 'PodBrilhar', '', 'Sem data', '', 50, 1, '', '', '', ''],
        [S('2026-11-07'), 'TikTok', 'Story', 'PodBrilhar', '', 'Planejado', '', 0, 0, '', '', '', ''],
      ] },
      'META': { linhas: [
        ['PROJEÇÃO VIEWS 2026'],
        ['', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'],
        ['TOTAL', 10, 10, 10, 10, 10, 10, 3000, 3000],
        ['Orgânico', 4, 4, 4, 4, 4, 4, 1000, 1000],
        ['Pago', 6, 6, 6, 6, 6, 6, 2000, 2000],
        ['Youtube', 5, 5, 5, 5, 5, 5, 1500, 1500],
        ['Orgânico', 2, 2, 2, 2, 2, 2, 500, 500],
        ['Pago', 3, 3, 3, 3, 3, 3, 1000, 1000],
      ] },
    },
    [id('ctt')]: {
      'Base de Dados': { linhas: [
        ['Data', 'Plataforma', 'Formato da campanha', 'Editoria', 'Nome da Campanha', 'Nome Influenciador Principal', 'Legenda/Caption', 'Link do Post',
          'Visualizações Totais', 'Engajamento Total', 'Investimento de mídia', 'Novos Seguidores'],
        [S('2026-11-03'), 'TikTok', '', '', 'Campanha X', 'Joana', 'Poupança', 'https://www.tiktok.com/@ctt/video/2', 1000, 20, 50, 4],
        [S('2026-11-04'), 'Youtube', '', '', 'Campanha X', 'Joana', 'Vídeo do YouTube', 'https://www.youtube.com/watch?v=ccccccccccc', 500, 5, 0, 1],
      ] },
      'Meta Banco CTT | Superação': { linhas: [
        ['Métrica', 'Meta Projeto', 'Atingido', '%'],
        ['Visualizações (Base)', 10000000, 12900000, ''],
        ['Visualizações (Superação)', 13500000, 12900000, ''],
        ['Engajamento (Base)', 30000, 68239, ''],
        ['Engajamento (Superação)', 41300, 68239, ''],
        ['Seguidores (Superação)', 3200, 2800, ''],
        ['Atualizado no dia: 24 de novembro'],
      ] },
    },
    [id('freeport')]: {
      'Base de Dados': { linhas: [
        ['Data', 'Plataforma', 'Propriedade', 'Editoria', 'Nome Influenciador Principal', 'Legenda/Caption', 'Link do Post', 'Visualizações Totais', 'Engajamento Total'],
        [S('2026-10-01'), 'Instagram', 'Reels', 'Moda', 'Rita', 'Look de outono', '', 800, 30],
      ] },
    },
    [id('brit')]: {
      'Base de Dados - até set': { linhas: [
        ['Data', 'Tipo de Post', 'Editoria', 'Creator', 'Legenda/Caption', 'Link do Post', 'Codigo do Post', 'Visualizações Totais', 'Engajamento Total',
          'Visualizações Orgânicas', 'Engajamento Orgânico', 'Novos Seguidores'],
        [S('2026-11-28'), 'Vídeo', 'Cozinha', 'Chef', 'Air fryer', '', 'bbbbbbbbbbb', 5000, 200, 300, 10, 7],
      ] },
      'Metas | Britânia': { linhas: [
        ['Métrica', 'Meta', 'Atingido', '%', '', '', 'TOTAL', 'Meta Projeto', 'Atingido', '%'],
        ['View total', 37200000, 24410568, '', '', '', 'View total', 37200000, 30000000],
        ['Engajamento orgânico', 12200, 5000, '', '', '', 'View orgânico', 370000, ''],
        ['TOTAL', 1, 1, '', '', '', 'Engajamento orgânico', 12200, 9000],
        ['Atualizado no dia: 20 de novembro', '', '', '', '', '', 'Atualizado no dia: 21 de novembro'],
      ] },
    },
    [id('est')]: {
      'Base de Dados - ATT até 31/10': { linhas: [
        ['Data', 'Tipo de Post', 'Editoria', 'Nome Influenciador Principal', 'Legenda/Caption', 'Link do Post', 'Visualizações', 'Engajamento',
          'Visualizações Orgânicas', 'Engajamento Orgânico', 'Inscritos'],
        [S('2026-10-31'), 'Vídeo', 'Carreira', 'Prof', 'Como estudar', 'https://youtu.be/e', 900, 30, 900, 30, 2],
      ] },
      'Meta | Estácio': { linhas: [['Visualizações', 165840, 105273], ['Interações', 4992, 3000]] },
    },
    [id('gua')]: {
      'BASE OLD': { linhas: [['Data']] },
      'BASE_STORY': { linhas: [['Data']] },
      'BASE': { linhas: [
        ['Data', 'Plataforma/Rede', 'Tipo de Post', 'Nome da Campanha', 'Nome do Influenciador Principal ', 'Legenda/Caption', 'Link do Post',
          'Visualizações Totais', 'Engajamento Total', 'Visualizações Orgânicas', 'Engajamento Orgânico', 'Tamanho do Influenciador'],
        [S('2025-12-30'), 'Instagram', 'Reels', 'Verão', 'X', 'Antigo', '', 100, 1, 100, 1],
        [S('2026-11-25'), 'TikTok', 'Vídeo', 'Fibras', 'Y', '<img src=x onerror=alert(1)> "aspas"\ne quebra', 'javascript:alert(1)', 7000, 70, 7000, 70, 'g '],
        [S('2026-11-26'), 'Instagram', 'Carrossel', 'Fibras', 'Z', 'Post só com engajamento', 'https://instagram.com/p/x', '', 500, '', ''],
      ] },
    },
  };
}

