/* Confere os números ao vivo (seção 9 do CLAUDE.md) antes do deploy.
   Uso: preencher .env.local com GOOGLE_SERVICE_ACCOUNT_JSON e rodar  npm run conferir
   Mostra só totais (nada de linhas de conteúdo) e o que falhou em cada base. */
import { consolidarTudo } from '../lib/consolidar.js';
import { fonteGoogle } from '../lib/google.js';

const n = v => v == null ? '—' : Math.round(v).toLocaleString('pt-BR');
const J = await consolidarTudo({ fonte: fonteGoogle });

console.log(`Lido em ${J.lidoEm} · ${J.contas.length} de 9 bases\n`);
J.falhas.forEach(f => console.log(`✖ ${f.id}: ${f.texto}`));
if (J.falhas.length) console.log('');

for (const c of J.contas) {
  const nr = J.rows.filter(r => r.conta === c.id).length, np = J.rows.filter(r => r.conta === c.id && r.status === 'publicado').length;
  console.log(`● ${c.nome} — corte ${c.corte || '—'} · planilha ${c.drive_mod || '—'} · ${np} publicados de ${nr} linhas`);
  (c.projeto ? c.projeto.kpis : []).forEach(k =>
    console.log(`    ${k.nome}: ${n(k.atingido)} de ${n(k.meta)}${k.meta_base != null ? ` (base ${n(k.meta_base)})` : ''} · fonte ${k.fonte}`));
}

console.log('\nReferência (27/11 e 30/11/26): Shark atingido na aba META 42.763.171 (±2%) · Fula 8.066.800 views / 34.369 eng. · OS 4.736.053 / 16.843 ·');
console.log('CTT 12.900.000 / 68.239 / 2.800 · Britânia view total 24.410.568 · Estácio 105.273 views orgânicas.');
console.log('(os valores mudam conforme o time atualiza as bases; diferenças pequenas são esperadas)\n');
console.log('Alertas:'); J.issues.forEach(i => console.log(`  [${i.nivel}] ${i.conta}: ${i.texto.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')}`));
