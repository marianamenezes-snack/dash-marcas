/* POST /api/sessao { senha } → cookie de sessão (30 dias)
   GET  /api/sessao          → { logado: true|false } (a página usa para decidir se mostra a tela de login)
   DELETE /api/sessao        → sai */
import { configurado, cookieSair, cookieSessao, podeTentar, senhaConfere, sessaoValida } from '../lib/auth.js';

function corpo(req){
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string') { try { return JSON.parse(b); } catch { return {}; } }
  return {};
}

export default async function handler(req, res){
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method === 'GET') return res.status(200).json({ logado: sessaoValida(req) });
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', cookieSair());
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ erro: 'Método não permitido.' });
  }
  if (!configurado()) return res.status(500).json({ erro: 'O servidor ainda não está configurado (APP_PASSWORD e SESSION_SECRET).' });
  const ip = String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim() || 'local';
  if (!podeTentar(ip)) return res.status(429).json({ erro: 'Muitas tentativas. Espere um minuto.' });
  if (!senhaConfere(corpo(req).senha)) return res.status(401).json({ erro: 'Senha incorreta.' });
  res.setHeader('Set-Cookie', cookieSessao());
  return res.status(200).json({ ok: true });
}
