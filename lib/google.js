/* ==========================================================================
   Acesso ao Google com a conta de serviço (só leitura)
   Credenciais vêm das variáveis de ambiente, nunca do código:
     GOOGLE_SERVICE_ACCOUNT_JSON  (o JSON inteiro da chave)
   ou GOOGLE_CLIENT_EMAIL + GOOGLE_PRIVATE_KEY (com \n escritos como texto).
   ========================================================================== */
import { JWT } from 'google-auth-library';

const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
];

export class Falha extends Error {
  constructor(code, msg){ super(msg || code); this.code = code; }
}

function credenciais(){
  const bruto = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (bruto) {
    let j; try { j = JSON.parse(bruto); } catch (e) { throw new Falha('config', 'GOOGLE_SERVICE_ACCOUNT_JSON não é um JSON válido.'); }
    return { email: j.client_email, key: j.private_key };
  }
  const email = process.env.GOOGLE_CLIENT_EMAIL, key = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  if (!email || !key) throw new Falha('config', 'Credenciais do Google não configuradas (GOOGLE_SERVICE_ACCOUNT_JSON).');
  return { email, key };
}

let cliente = null;
export function emailContaServico(){ try { return credenciais().email || ''; } catch (e) { return ''; } }

async function token(){
  if (!cliente) { const { email, key } = credenciais(); cliente = new JWT({ email, key, scopes: SCOPES }); }
  const t = await cliente.getAccessToken();
  if (!t || !t.token) throw new Falha('auth', 'Não foi possível autenticar a conta de serviço no Google.');
  return t.token;
}

async function chamar(url){
  const ctl = new AbortController(); const tmr = setTimeout(() => ctl.abort(), 45e3);
  try {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${await token()}` }, signal: ctl.signal });
    if (r.ok) return r.json();
    if (r.status === 403) throw new Falha('sem_acesso', `A conta de serviço não tem acesso a esta planilha. Compartilhe-a como Leitor com ${emailContaServico() || 'o e-mail da conta de serviço'}.`);
    if (r.status === 404) throw new Falha('nao_encontrada', 'Planilha não encontrada (o ID mudou ou ela foi apagada).');
    if (r.status === 429) throw new Falha('limite', 'O Google limitou as leituras agora. Tente "Atualizar dados" em um minuto.');
    // a mensagem do Google vai para a página: tira caracteres de marcação
    let det = ''; try { det = String(((await r.json()).error || {}).message || '').replace(/[<>&"'`]/g, ''); } catch (e) {}
    throw new Falha('google_' + r.status, `O Google respondeu ${r.status}${det ? ': ' + det.slice(0, 160) : ''}.`);
  } catch (e) {
    if (e instanceof Falha) throw e;
    if (e && e.name === 'AbortError') throw new Falha('timeout', 'O Google não respondeu em 45 segundos.');
    throw new Falha('rede', 'Falha de rede ao falar com o Google.');
  } finally { clearTimeout(tmr); }
}

/* Fonte de dados real. A consolidação só conhece esta interface,
   então os testes trocam por uma fonte falsa com as mesmas funções. */
export const fonteGoogle = {
  // spreadsheets.get: { ranges?: string[], fields: string[], includeGridData?: bool } → JSON do Sheets
  async planilha(id, { ranges = [], fields = [], includeGridData = false } = {}){
    const q = new URLSearchParams();
    if (includeGridData) q.set('includeGridData', 'true');
    ranges.forEach(r => q.append('ranges', r));
    if (fields.length) q.set('fields', fields.join(','));
    return chamar(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}?${q}`);
  },
  // Drive: data da última alteração (ISO, UTC)
  async modificadoEm(id){
    const q = new URLSearchParams({ fields: 'modifiedTime', supportsAllDrives: 'true' });
    const r = await chamar(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?${q}`);
    return r && r.modifiedTime || null;
  },
};
