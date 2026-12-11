/* Testes da API: login (senha + cookie de sessão) e /api/dados sem credenciais do Google. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const SENHA = 'senha-de-teste-123';
process.env.APP_PASSWORD = SENHA;
process.env.SESSION_SECRET = 'x'.repeat(48);

const { default: dados } = await import('../api/dados.js');
const { default: login } = await import('../api/sessao.js');

function resFalso(){
  return { h: {}, code: 0, body: null,
    setHeader(k, v){ this.h[k.toLowerCase()] = v; }, status(c){ this.code = c; return this; }, json(b){ this.body = b; return this; } };
}
async function entrar(senha, ip = '1.1.1.1'){
  const res = resFalso();
  await login({ method: 'POST', headers: { 'x-forwarded-for': ip }, body: { senha } }, res);
  return res;
}
const cookieDe = res => String(res.h['set-cookie'] || '').split(';')[0];

test('sem sessão, /api/dados responde 401 e não entrega números', async () => {
  const res = resFalso();
  await dados({ method: 'GET', query: {}, headers: {} }, res);
  assert.equal(res.code, 401);
  assert.equal(res.body.contas, undefined);
  assert.match(res.h['cache-control'], /no-store/);
});

test('cookie falsificado ou vencido não abre os dados', async () => {
  for (const cookie of ['dm_sess=9999999999.assinatura-falsa', `dm_sess=${Math.floor(Date.now() / 1000) - 10}.abc`, 'outro=1']) {
    const res = resFalso();
    await dados({ method: 'GET', query: {}, headers: { cookie } }, res);
    assert.equal(res.code, 401, cookie);
  }
});

test('senha errada → 401; senha certa → cookie HttpOnly/Secure/SameSite de 30 dias', async () => {
  const errada = await entrar('chute', '2.2.2.2');
  assert.equal(errada.code, 401);
  assert.equal(errada.h['set-cookie'], undefined);
  const certa = await entrar(SENHA, '2.2.2.2');
  assert.equal(certa.code, 200);
  const c = certa.h['set-cookie'];
  assert.match(c, /^dm_sess=\d+\.[\w-]+;/);
  assert.match(c, /HttpOnly/); assert.match(c, /Secure/); assert.match(c, /SameSite=Strict/); assert.match(c, /Max-Age=2592000/);
});

test('com sessão e sem credenciais do Google, /api/dados responde JSON com as 9 falhas, sem quebrar', async () => {
  delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON; delete process.env.GOOGLE_CLIENT_EMAIL; delete process.env.GOOGLE_PRIVATE_KEY;
  const cookie = cookieDe(await entrar(SENHA, '3.3.3.3'));
  const res = resFalso();
  await dados({ method: 'GET', query: {}, headers: { cookie } }, res);
  assert.equal(res.code, 200);
  assert.match(res.h['cache-control'], /no-store/);
  assert.equal(res.h['x-robots-tag'], 'noindex, nofollow');
  assert.equal(res.body.contas.length, 0);
  assert.equal(res.body.falhas.length, 9);
  assert.match(res.body.falhas[0].texto, /Credenciais do Google não configuradas/);
});

test('GET /api/sessao diz se está logado; DELETE apaga o cookie', async () => {
  const cookie = cookieDe(await entrar(SENHA, '4.4.4.4'));
  const r1 = resFalso(); await login({ method: 'GET', headers: { cookie } }, r1);
  assert.deepEqual(r1.body, { logado: true });
  const r2 = resFalso(); await login({ method: 'GET', headers: {} }, r2);
  assert.deepEqual(r2.body, { logado: false });
  const r3 = resFalso(); await login({ method: 'DELETE', headers: { cookie } }, r3);
  assert.match(r3.h['set-cookie'], /Max-Age=0/);
});

test('mais de 8 tentativas por minuto do mesmo IP → 429', async () => {
  let ultima;
  for (let i = 0; i < 9; i++) ultima = await entrar('chute', '5.5.5.5');
  assert.equal(ultima.code, 429);
});

test('sem APP_PASSWORD/SESSION_SECRET o painel fica fechado (falha segura)', async () => {
  const guarda = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = 'curto';
  try {
    const r1 = await entrar(SENHA, '6.6.6.6');
    assert.equal(r1.code, 500);
    const r2 = resFalso(); await dados({ method: 'GET', query: {}, headers: { cookie: 'dm_sess=1.2' } }, r2);
    assert.equal(r2.code, 500);
    assert.equal(r2.body.contas, undefined);
  } finally { process.env.SESSION_SECRET = guarda; }
});

test('API recusa métodos diferentes de GET', async () => {
  const res = resFalso();
  await dados({ method: 'POST', query: {}, headers: {} }, res);
  assert.equal(res.code, 405);
});
