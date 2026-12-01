/* Teste da API sem credenciais do Google: não pode quebrar, só listar as falhas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('API sem credenciais do Google responde JSON com as 9 falhas, sem quebrar', async () => {
  delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON; delete process.env.GOOGLE_CLIENT_EMAIL; delete process.env.GOOGLE_PRIVATE_KEY;
  const { default: handler } = await import('../api/dados.js');
  const res = { h: {}, code: 0, body: null,
    setHeader(k, v){ this.h[k.toLowerCase()] = v; }, status(c){ this.code = c; return this; }, json(b){ this.body = b; return this; } };
  await handler({ method: 'GET', query: {} }, res);
  assert.equal(res.code, 200);
  assert.match(res.h['cache-control'], /no-store/);
  assert.equal(res.h['x-robots-tag'], 'noindex, nofollow');
  assert.equal(res.body.contas.length, 0);
  assert.equal(res.body.falhas.length, 9);
  assert.match(res.body.falhas[0].texto, /Credenciais do Google não configuradas/);
});

test('API recusa métodos diferentes de GET', async () => {
  const { default: handler } = await import('../api/dados.js');
  const res = { h: {}, code: 0, setHeader(k, v){ this.h[k.toLowerCase()] = v; }, status(c){ this.code = c; return this; }, json(){ return this; } };
  await handler({ method: 'POST', query: {} }, res);
  assert.equal(res.code, 405);
});
