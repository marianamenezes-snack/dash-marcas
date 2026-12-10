/* ==========================================================================
   GET /api/dados  → JSON consolidado das 9 bases
   GET /api/dados?atualizar=1  → ignora o cache (no máximo 1 vez por minuto)
   Só responde com sessão válida (login pedido pela usuária em 10/12/2026; ver lib/auth.js).
   ========================================================================== */
import { consolidarTudo } from '../lib/consolidar.js';
import { fonteGoogle } from '../lib/google.js';
import { protegido } from '../lib/auth.js';

const VALIDADE = 10 * 60e3;      // cache de 10 minutos
const INTERVALO_FORCAR = 60e3;   // "Atualizar dados": no máximo 1 vez por minuto

// cache em memória da instância (some quando a Vercel desliga a função; aí a próxima visita relê)
let cache = null;          // { dados, em }
let emAndamento = null;    // leitura em curso, compartilhada entre visitas simultâneas
let ultimaForcada = 0;

function ler(){
  if (!emAndamento) {
    emAndamento = consolidarTudo({ fonte: fonteGoogle })
      .then(dados => {
        // se TODAS as bases falharam, não troca um cache bom por um vazio
        if (dados.contas.length || !cache) cache = { dados, em: Date.now() };
        return cache.dados;
      })
      .finally(() => { emAndamento = null; });
  }
  return emAndamento;
}

export default async function handler(req, res){
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ erro: 'Método não permitido.' }); }
  if (!protegido(req, res)) return;

  const forcar = String((req.query && req.query.atualizar) || '') === '1';
  const agora = Date.now();
  let aviso = null;
  try {
    let dados;
    if (forcar && agora - ultimaForcada >= INTERVALO_FORCAR) {
      ultimaForcada = agora;
      dados = await ler();
    } else if (cache && agora - cache.em < VALIDADE) {
      if (forcar) aviso = 'As planilhas foram lidas há menos de 1 minuto. Mostrando essa leitura.';
      dados = cache.dados;
    } else {
      dados = await ler();
    }
    return res.status(200).json(aviso ? { ...dados, aviso } : dados);
  } catch (e) {
    console.error('falha ao montar /api/dados', e && e.code, e && e.message);
    if (cache) return res.status(200).json({ ...cache.dados, aviso: 'Não deu para ler as planilhas agora; mostrando a última leitura.' });
    const config = e && e.code === 'config';
    return res.status(500).json({ erro: config ? 'O servidor ainda não está configurado (credenciais do Google).' : 'Não foi possível ler as planilhas agora.' });
  }
}
