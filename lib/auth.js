/* ==========================================================================
   Senha do painel (mesmo modelo do Ranking de Creators)
   APP_PASSWORD   senha que o time da Snack digita para entrar
   SESSION_SECRET segredo longo e aleatório (32+ caracteres) que assina o cookie
   Sem essas variáveis a API fica fechada (falha segura): ninguém vê os números.
   Login pedido pela usuária em 10/12/2026 (antes o site era aberto).
   ========================================================================== */
import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'dm_sess';
const VALIDADE_S = 30 * 24 * 3600; // 30 dias

function segredo(){
  const s = process.env.SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}

const assinar = (texto, s) => createHmac('sha256', s).update(texto).digest('base64url');

function iguais(a, b){
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function configurado(){
  return Boolean(process.env.APP_PASSWORD && segredo());
}

/** Compara a senha sem vazar tempo (compara os HMACs, que têm o mesmo tamanho) */
export function senhaConfere(senha){
  const s = segredo(), certa = process.env.APP_PASSWORD;
  if (!s || !certa || typeof senha !== 'string' || !senha) return false;
  return iguais(assinar(senha, s), assinar(certa, s));
}

export function cookieSessao(){
  const s = segredo();
  const exp = Math.floor(Date.now() / 1000) + VALIDADE_S;
  return `${COOKIE}=${exp}.${assinar(String(exp), s)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${VALIDADE_S}`;
}

export const cookieSair = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export function sessaoValida(req){
  const s = segredo();
  if (!s) return false;
  const bruto = String((req.headers && req.headers.cookie) || '')
    .split(';').map(p => p.trim()).find(p => p.startsWith(COOKIE + '='));
  if (!bruto) return false;
  const [exp, sig] = bruto.slice(COOKIE.length + 1).split('.');
  if (!exp || !sig || !iguais(sig, assinar(exp, s))) return false;
  return Number(exp) > Date.now() / 1000;
}

/** Exige sessão. Devolve false se já respondeu (401 ou 500). */
export function protegido(req, res){
  if (!configurado()) {
    res.status(500).json({ erro: 'O servidor ainda não está configurado (APP_PASSWORD e SESSION_SECRET).', login: true });
    return false;
  }
  if (!sessaoValida(req)) {
    res.status(401).json({ erro: 'Entre com a senha do painel.', login: true });
    return false;
  }
  return true;
}

// freio simples para tentativas de senha (por instância da função): 8 por minuto por IP
const tentativas = new Map();
export function podeTentar(ip){
  const agora = Date.now();
  const t = (tentativas.get(ip) || []).filter(x => agora - x < 60e3);
  t.push(agora);
  tentativas.set(ip, t);
  if (tentativas.size > 5000) tentativas.clear();
  return t.length <= 8;
}
