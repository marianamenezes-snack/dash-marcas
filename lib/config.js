/* ==========================================================================
   Configuração do Painel de Marcas (fácil de editar)
   Bases, nomes, siglas, cores e as metas que NÃO estão em abas das planilhas.
   Para adicionar uma marca: ver a seção 8 do CLAUDE.md.
   ========================================================================== */

export const CONFIG = {
  // metas que não estão em abas da base
  ctt_mensal: { views: 1227400, eng: 3760, seg: 296, taxa: 0.003 },          // superação, por mês
  ctt_meses: ['2026-01','2026-02','2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12','2027-01'],
  ctt_periodo: { ini: '2026-01-01', fim: '2027-01-31' },
  // Fula: metas passadas pela usuária em 07/12/2026. As mensais (meta_mes_*) valem para todos os meses
  // e têm prioridade sobre a aba "meta | atualizado…" da planilha, que estava desatualizada.
  fula: { ini: '2026-08-01', fim: '2027-03-31', meta_views: 14048780, meta_eng: 50824, meta_mes_views: 2341463, meta_mes_eng: 8471,
          invest_mes: 1440, nova_desde: '2026-10',
          meses: ['2026-08','2026-09','2026-10','2026-11','2026-12','2027-01','2027-02','2027-03'] },
  // Oliveira da Serra: metas passadas pela usuária em 07/12/2026 (mesma regra da Fula: as mensais valem
  // para todos os meses e passam na frente da aba de meta).
  os:   { ini: '2026-09-01', fim: '2027-03-31', meta_views: 6923077, meta_eng: 24923, meta_mes_views: 1153846, meta_mes_eng: 4154,
          invest_mes: 1080, nova_desde: '2026-11',
          meses: ['2026-09','2026-10','2026-11','2026-12','2027-01','2027-02','2027-03'] },
  shark: { ini: '2026-09-01', fim: '2026-11-30', meta_padrao: 55e6, formato_linear: 'Shark Tank Linear' },
  brit_periodo: { ini: '2026-01-01', fim: '2026-12-31' },   // 11/12/2026: igual à aba de metas (jan–dez/26, 12 meses)
  est_periodo:  { ini: '2026-05-01', fim: '2027-04-30' },
  alerta_base_parada_dias: 20,
  // bolinha "conteúdo até": verde até N1 dias, amarelo até N2, vermelho depois. Padrão [2, 5].
  // CTT: a base é atualizada uma vez por mês (pedido da usuária, 11/12/2026)
  frescor: { ctt: [31, 40] },
  alerta_sem_link_desde: '2026-10-01',
};

// Ordem de exibição = ordem desta lista.
export const BASES = [
  { id:'shark', sheet:'1dcnS3eHOe0hCrxhKGPEYmVFBg-GiSAMBOGghDsLtIwI', gid:'1625119055' },
  { id:'fula',  sheet:'18fH-pT0kDatX2kOcnLEGkxx6g_7O67loIY41zZ0sn50' },
  { id:'os',    sheet:'1xWqKhfmzqC505du4j-wH2RNVW-rHsfZ20Qxy71sBmI4', gid:'13705809' },
  { id:'bic',   sheet:'1BNDuOIV2T22SKkSO1-k1FVbB5dyHuwrlFuArBDjFR1Q', gid:'408885447' },
  { id:'ctt',   sheet:'1IOXf45Tud2UE3_nGnAjEmRI-tvqlMSPghhvZ9kOFhNI' },
  { id:'freeport', sheet:'14Y858LqfAxYwK570r_nvUVqb6K_EA4LNilwLx-TtEe8' },
  { id:'brit',  sheet:'1q-6nW81ja03hhOT-gtSJi7_YIYZZRYoEzP1ffl8gXVs' },
  { id:'est',   sheet:'171A_zrif3E5lHwCWtFtp5WyC8Xo1D_lLpsxT-0NTX1o' },
  { id:'gua',   sheet:'1wKJ4PYHURelb8eXni72q0qsvsR2CIucWeXVq5B0otVY', gid:'452832601' },
];

export const NOMES = {shark:'Shark Tank',fula:'Fula',os:'Oliveira da Serra',bic:'BIC · PodBrilhar',ctt:'Banco CTT',freeport:'Via Outlet',brit:'Britânia',est:'Estácio',gua:'Guaraná Antarctica'};
export const SIGLAS = {shark:'ST',fula:'FU',os:'OS',bic:'BI',ctt:'CT',freeport:'VO',brit:'BR',est:'ES',gua:'GA'};
export const PAL = {shark:'#c66d8c',fula:'#d39237',os:'#5f9a7d',bic:'#6a82c6',ctt:'#c4574e',freeport:'#9581c4',brit:'#3f9aa6',est:'#557fb3',gua:'#3a8457'};
