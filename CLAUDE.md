# CLAUDE.md — Painel de Marcas · Snack (versão Vercel)

> Instruções para o Claude Code reproduzir o **Painel de Marcas** da Snack como um site na **Vercel**,
> lendo as 9 bases do Google Planilhas ao vivo. Escrito em 01/12/2026 a partir do projeto feito no Claude.
> **Desde 10/12/2026 o site tem tela de login** (pedido da usuária; de 01/12 a 10/12 ficou aberto). Uma senha só para o time da Snack (`APP_PASSWORD`), sessão de 30 dias.
> Os dados continuam confidenciais: nada de dados das marcas dentro do HTML, do JS ou do repositório.

---

## 0. Como trabalhar comigo (preferências do usuário — seguir sempre)

- Responder sempre em **português**.
- Os dados são confidenciais: nada de dados das marcas dentro do HTML, do JS ou do repositório. O site pede a senha do time (tela de login desde 10/12/2026).
- Quando mudar um arquivo, entregar o **arquivo completo**, nunca trechos. O usuário cola o código inteiro e já teve erro com colagem parcial.
- **Tokens e credenciais nunca vão para o código nem para o chat.** Ficam em variáveis de ambiente da Vercel (e em `.env.local`, que está no `.gitignore`).
  - Apify: no código, só o placeholder `CODIGOAPIFYAQUI`, que o usuário troca.
  - Meta: `META_TOKEN` nas Propriedades do script (Apps Script).
- Sempre **conferir se os arquivos foram realmente criados/enviados** antes de dizer que terminou.
- Antes de qualquer deploy, rodar os testes da seção 9 e mostrar o resultado.

---

## 1. O que é o projeto

A Snack é uma agência de conteúdo. O painel reúne as métricas de conteúdo das marcas ativas. Cada marca tem a sua base no Google Planilhas.

O painel mostra:
- realizado × metas (do mês e do período/campanha) e o *pacing*;
- top 5 conteúdos e médias de cada marca;
- qualidade dos dados (alertas).

Ao lado do painel, cada base tem scripts no **Apps Script** que preenchem os números automaticamente (YouTube pela API oficial; TikTok pelo Apify). Esses scripts **não** fazem parte deste repositório (ver seção 10).

### Histórico (para entender as decisões)
1. Primeiro o painel era um **HTML local** gerado por `consolidar_bases.py` (Python + openpyxl, lendo .xlsx baixados).
2. Depois virou um **artefato do Claude** que lia as planilhas ao vivo pelo conector do Google Sheets e guardava um "retrato" dos números para convidados. Limitações: só lê com a conta de quem está vendo, não aceita link público com conectores e o retrato só atualizava quando a dona abria a página.
3. **Agora (este repositório):** site na Vercel com uma função de servidor que lê as planilhas com uma **conta de serviço do Google**, com tela de login (senha do time).

Arquivos de referência que acompanham este CLAUDE.md (colocar em `referencia/`, **não publicar**):
- `referencia/painel_template.html` — visual aprovado (do pacote original, com o placeholder `/*DATA*/null`).
- `referencia/painel_artefato_atual.html` — a última versão publicada no Claude (visual + leitura ao vivo + consolidação em JS). **É a fonte mais atualizada da lógica.**
- `referencia/consolidacao_referencia.js` — só o trecho de leitura/consolidação da versão do Claude, separado para facilitar o porte.
- `referencia/consolidar_bases.py` — a especificação original em Python.

---

## 2. Arquitetura na Vercel

```
painel-de-marcas/
├─ public/
│  └─ index.html          ← visual aprovado; busca /api/dados ao carregar
├─ api/
│  ├─ dados.js            ← função Node: lê as 9 planilhas, consolida e devolve JSON (só com sessão)
│  └─ sessao.js           ← POST entra (cookie de 30 dias), GET diz se está logado, DELETE sai
├─ lib/
│  ├─ auth.js             ← senha do painel: confere APP_PASSWORD, assina/valida o cookie com SESSION_SECRET
│  ├─ google.js           ← autenticação da conta de serviço (Sheets + Drive, só leitura)
│  ├─ config.js           ← BASES, CONFIG de metas fixas, nomes, siglas, cores
│  └─ consolidar.js       ← SPECS de cada marca (porte da seção 5)
├─ scripts/
│  └─ conferir.js         ← npm run conferir: totais ao vivo para comparar com a seção 9
├─ test/
│  ├─ planilhas-falsas.js ← planilhas falsas com os cabeçalhos reais
│  ├─ consolidar.test.js  ← testes com planilhas falsas (seção 9)
│  └─ api.test.js         ← login, sessão e API sem credenciais
├─ package.json
├─ vercel.json            ← opcional (região gru1, duração máxima da função)
├─ .env.example
└─ .gitignore             ← .env*, node_modules, referencia/ com dados
```

- **Sem framework.** Página estática + Vercel Functions (Node).
- Dependência única: `google-auth-library` + `fetch` (REST do Sheets e do Drive).
- Região sugerida: `gru1` (São Paulo).

### 2.1 Autenticação no Google (conta de serviço)
1. No Google Cloud, criar um projeto, ativar **Google Sheets API** e **Google Drive API**.
2. Criar uma **conta de serviço** e gerar uma chave JSON.
3. **Compartilhar as 9 planilhas com o e-mail da conta de serviço como Leitor.** As planilhas ficam num Drive compartilhado da Snack; também dá para adicionar a conta de serviço ao Drive compartilhado como Leitor.
4. Na Vercel, criar a variável `GOOGLE_SERVICE_ACCOUNT_JSON` com o conteúdo do JSON (ou `GOOGLE_CLIENT_EMAIL` + `GOOGLE_PRIVATE_KEY`, trocando `\n` na chave).
5. Escopos: `https://www.googleapis.com/auth/spreadsheets.readonly` e `https://www.googleapis.com/auth/drive.metadata.readonly`.

### 2.2 Acesso
- **Tela de login** (desde 10/12/2026, pedido da usuária; mesmo modelo do Ranking de Creators):
  - a página (`public/index.html`) não tem dados; ela chama `/api/dados`, que responde **401** sem sessão, e aí a página mostra a tela de login;
  - `POST /api/sessao { senha }` compara com `APP_PASSWORD` (HMAC, tempo constante) e devolve o cookie `dm_sess` (HttpOnly, Secure, SameSite=Strict, 30 dias) assinado com `SESSION_SECRET`;
  - até 8 tentativas por minuto por IP; botão **Sair** no cabeçalho;
  - o endereço é `/api/sessao` (e não `/api/login`) porque o login com e-mail que fica na frente de dash-marcas.snackcontent.com usa `/api/login`; os dois não podem ter o mesmo caminho (11/12/2026);
  - **falha segura:** sem `APP_PASSWORD` ou `SESSION_SECRET` (32+ caracteres) a API fica fechada para todos.
  - Para trocar a senha: mudar `APP_PASSWORD` na Vercel e fazer redeploy. Para derrubar todas as sessões: trocar `SESSION_SECRET`.
- Cabeçalhos (em `vercel.json`): `X-Robots-Tag: noindex`, `Cache-Control: private, no-store`, CSP só com o próprio site.
- O "Atualizar dados" relê no máximo 1 vez por minuto, para ninguém esgotar a cota do Google.

### 2.3 Cache e atualização
- `/api/dados` responde com `Cache-Control: private, max-age=0` e mantém um cache em memória/KV de **10 minutos** (a função não deve bater no Google a cada visita).
- `/api/dados?atualizar=1` (botão "Atualizar dados") ignora o cache, com limite de 1 vez por minuto.
- O JSON inclui `lidoEm` (ISO) para o carimbo "Lido das planilhas em dd/mm hh:mm".

### 2.4 Variáveis de ambiente (`.env.example`)
```
GOOGLE_SERVICE_ACCOUNT_JSON=
APP_PASSWORD=          # senha que o time digita na tela de login (a usuária cadastra na Vercel)
SESSION_SECRET=        # 32+ caracteres aleatórios; assina o cookie de sessão
```

---

## 3. Marcas, bases e metas

Fonte: doc "Marcas Ativas" no Drive (`151lZ-sVF_pzyWG3UAXJ8VzBjuiSF3vW-LaZ7lJ_PhDY`); o usuário mantém links e metas atualizados ali.
URL de cada base: `https://docs.google.com/spreadsheets/d/<ID>/edit` (com `?gid=<gid>#gid=<gid>` quando houver).

| id | Marca | País / redes | ID da planilha | gid | Moeda |
|---|---|---|---|---|---|
| shark | Shark Tank | BR · YouTube | `1dcnS3eHOe0hCrxhKGPEYmVFBg-GiSAMBOGghDsLtIwI` | 1625119055 | BRL |
| fula | Fula | PT · TikTok | `18fH-pT0kDatX2kOcnLEGkxx6g_7O67loIY41zZ0sn50` | — | EUR |
| os | Oliveira da Serra | PT · TikTok | `1xWqKhfmzqC505du4j-wH2RNVW-rHsfZ20Qxy71sBmI4` | 13705809 | EUR |
| bic | BIC · PodBrilhar | BR · YouTube, Instagram, TikTok | `1BNDuOIV2T22SKkSO1-k1FVbB5dyHuwrlFuArBDjFR1Q` (base nova desde 11/12/2026; a antiga `16JNgEYbDBhEIHHhMSeTjEsHPuiL_3qxlntKUgPppig8` não é mais usada) | 408885447 | BRL |
| ctt | Banco CTT | PT · TikTok | `1IOXf45Tud2UE3_nGnAjEmRI-tvqlMSPghhvZ9kOFhNI` | — | EUR |
| freeport | Via Outlet (antes Freeport; id interno continua freeport) | PT · Instagram | `14Y858LqfAxYwK570r_nvUVqb6K_EA4LNilwLx-TtEe8` | — | EUR |
| brit | Britânia | BR · YouTube | `1q-6nW81ja03hhOT-gtSJi7_YIYZZRYoEzP1ffl8gXVs` | — | BRL |
| est | Estácio | BR · YouTube | `171A_zrif3E5lHwCWtFtp5WyC8Xo1D_lLpsxT-0NTX1o` | — | BRL |
| gua | Guaraná Antarctica | BR · Instagram, TikTok, YouTube, X, Facebook | `1wKJ4PYHURelb8eXni72q0qsvsR2CIucWeXVq5B0otVY` | 452832601 | BRL |

Ordem de exibição = **alfabética pelo nome** (pedido da usuária, 11/12/2026, enquanto não há prioridade entre as marcas; a página ordena ao carregar). Siglas: ST, FU, OS, BI, CT, VO, BR, ES, GA (ST e GA a pedido da usuária, 07/12/2026; Freeport virou Via Outlet · VO em 10/12/2026).

**Cores por cliente:** shark `#c66d8c` · fula `#d39237` · os `#5f9a7d` · bic `#6a82c6` · ctt `#c4574e` · freeport `#9581c4` · brit `#3f9aa6` · est `#557fb3` · gua `#3a8457`.

### 3.1 Metas
| Marca | Metas | Período | De onde vem |
|---|---|---|---|
| Shark Tank | 55M **impressões**, só episódios **lineares** (Formato = "Shark Tank Linear"), publicados desde 01/09/26. **Impressões = "Impressões Miniatura" (col. I) + "Impressões Anúncios" (col. J)** (mudança de 30/11/26). Mídia junta, sem divisão orgânica | 01/09/26 → 30/11/26 | Meta: aba `META | …`, linha "Impressions VODs" (col. F = meta, col. G = atingido do time). Padrão 55e6 se não achar. Atingido: **somado da base** |
| Fula | **Atualizado em 07/12/26 pela usuária:** período 14.048.780 views · 50.824 interações. Mensais: 2.341.463 views e 8.471 interações, **em todos os meses** | 01/08/26 → 31/03/27 | Tudo no CONFIG (`meta_mes_views`/`meta_mes_eng` passam na frente da aba `meta | atualizado dia …`, que estava com 1.538.462 / 3.826). Investimento mensal € 1.440 |
| Oliveira da Serra | **Atualizado em 07/12/26 pela usuária:** período 6.923.077 views · 24.923 interações. Mensais: 1.153.846 views e 4.154 interações, **em todos os meses** | 01/09/26 → 31/03/27 | Tudo no CONFIG, como na Fula (a aba tinha 2.870 / 5.143 de interações e 30.857 no período). Investimento mensal € 1.080 |
| BIC | Mensais por plataforma (Todas/YouTube/Instagram/TikTok) × (views totais, orgânicas, pagas) × mai–dez/26 | mai–dez/26 | Aba `META` |
| Banco CTT | **Só TikTok em todo o painel** (pedido da usuária, 11/12/2026: os vídeos de YouTube da base, jul–ago/26, são descartados na leitura; `meta_plat: 'TikTok'` na conta, e a página filtra realizado, ritmo e taxa por essa rede). Mensais de superação: 1.227.400 views · 3.760 eng. · 296 seguidores · taxa 0,3% (jan/26–jan/27). Período (superação): 13,5M views · 41.300 eng. · 3.200 seg., com "meta base" ao lado | 01/01/26 → 31/01/27 | Mensais no CONFIG. Período: aba `Meta Banco CTT` (Meta Projeto / **Atingido do time**) |
| Via Outlet | Sem meta | — | — |
| Britânia | 6 KPIs: view total 37,2M · eng. total 272,2 mil · inscritos 14,2 mil · view VOD 5,1M · view orgânico 370 mil · eng. orgânico 12,2 mil | 01/01/26 → 31/12/26 (corrigido em 11/12/2026 a pedido da usuária, igual à aba: "janeiro a dezembro/26, 12 meses"; antes ia até 31/01/27) | Aba `Metas | Britânia` (A1:J30), tabela **"Metas Anuais 2026 (Resultados 2025+2026)"** nas colunas G:J: atingido = o que os conteúdos de **2025 e 2026** renderam **em 2026**, mídia e orgânico (pedido da usuária, 11/12/2026). Linhas sem atingido ficam de fora. No detalhe, abaixo de "Metas do período", aparece em itálico o texto que explica isso (`projeto.obs`). Se essa tabela sumir, usa a de A:D (só conteúdos de 2026) e gera alerta |
| Estácio | Só orgânicas: 165.840 views · 4.992 interações | 01/05/26 → 30/04/27 | Aba `Meta | Estácio` (**Atingido do time**) |
| Guaraná | Metas por campanha, fora da base → "sem meta" | — | — |

- O "Atingido" de Britânia, Estácio e Banco CTT é o valor registrado pelo time na aba de meta (números do canal/perfil inteiro), não a soma da base.
- Fula, Oliveira da Serra e Shark Tank têm o atingido somado direto da base.

### 3.2 Bloco CONFIG (em `lib/config.js`, fácil de editar)
```js
export const CONFIG = {
  ctt_mensal: { views: 1227400, eng: 3760, seg: 296, taxa: 0.003 },
  ctt_meses: ['2026-01', … , '2026-12', '2027-01'],
  ctt_periodo: { ini: '2026-01-01', fim: '2027-01-31' },
  fula: { ini: '2026-08-01', fim: '2027-03-31', meta_views: 14048780, meta_eng: 50824, meta_mes_views: 2341463, meta_mes_eng: 8471,
          invest_mes: 1440, nova_desde: '2026-10', meses: ['2026-08', … ,'2027-03'] },
  // meta_mes_* (opcional): meta mensal fixa para todos os meses; quando existe, a aba de meta é ignorada
  os:   { ini: '2026-09-01', fim: '2027-03-31', meta_views: 6923077, meta_eng: 24923, meta_mes_views: 1153846, meta_mes_eng: 4154,
          invest_mes: 1080, nova_desde: '2026-11',
          meses: ['2026-09', … ,'2027-03'] },
  shark: { ini: '2026-09-01', fim: '2026-11-30', meta_padrao: 55e6, formato_linear: 'Shark Tank Linear' },
  brit_periodo: { ini: '2026-01-01', fim: '2026-12-31' },
  est_periodo:  { ini: '2026-05-01', fim: '2027-04-30' },
  alerta_base_parada_dias: 20,
  alerta_sem_link_desde: '2026-10-01',
};
```

---

## 4. Regras de cálculo (não mudar sem o usuário pedir)

**"Hoje"** = data atual no fuso `America/Sao_Paulo`. Linhas com data futura não entram.

**Status "publicado"** = linha com views > 0 **ou** interações > 0 (desde 11/12/2026: no Guaraná, posts de imagem/carrossel do Instagram vêm só com engajamento, sem views, e ficavam fora do realizado). **Decisão da usuária (11/12/2026), Guaraná:** post sem views quase sempre é carrossel ou imagem; ele **tem que ser considerado** — entra com 0 views e com o engajamento normal. Não filtrar nem tratar como erro. **Taxa de engajamento** (interações ÷ views) usa **só os posts com views**: os sem views ficam fora do numerador e do denominador (decisão da usuária, 11/12/2026). Linhas futuras ou sem números ficam "planejado" e não entram no realizado. Shark Tank: só linhas com Status = "Publicado".

**Corte** de cada conta = data do último conteúdo publicado na base, **ou** a data no nome da aba de dados quando ela tiver ("dados | atualizado dia 16/11" → 16/11; aceitar também "dia 1611"). Usam o nome da aba: Fula e Shark Tank. Oliveira da Serra usava até 14/12/2026; com a aba `DADOS` (sem data no nome) o corte passou a ser o último conteúdo publicado. Ano: o mais recente que não passe de hoje.

**Pacing do mês** = realizado no mês até o corte ÷ (meta do mês × dia do corte ÷ dias do mês).
- Taxa de engajamento (interações ÷ views) é comparada direto com a meta, sem depender do dia.
- Comparativo: mesmo número de dias do mês anterior.

**Pacing do período** = acumulado ÷ (meta × fração do período decorrida). A fração usa a data de atualização da aba de meta ("Atualizado no dia: 24 de novembro") ou o corte.

**Ano ("2026 · ano todo")**:
- Meta do ano = soma das metas mensais; esperado = soma do esperado de cada mês até o corte; taxa = média das metas mensais;
- investimento planejado = soma só dos meses com conteúdo;
- comparações com o período anterior ficam com traço (não há dados de 2025).

**Cores de status:** verde ≥ 100% do ritmo · amarelo 85–99% · vermelho < 85% · cinza sem meta.
**Frescor da base:** verde até 2 dias · amarelo 3–5 · vermelho > 5. **Banco CTT:** verde até 31 dias · amarelo 32–40 · vermelho > 40, porque a base é atualizada uma vez por mês (pedido da usuária, 11/12/2026; `CONFIG.frescor` em `lib/config.js`).

**Médias da marca** — média **aritmética** (não mediana, decisão do usuário): posts; views/post; interações/post; taxa = interações ÷ views. No mês, comparar com a média dos 3 meses anteriores completos; no ano, só o ano.

**Plataformas:** a grafia é unificada na leitura ("Youtube" → "YouTube" etc.). O filtro do Top 5 lista todas as redes que a marca teve no ano; se a rede não tem post no período, aparece "Sem conteúdos publicados em <rede> no período".

**BIC — Stories Orgânicos do Instagram:** só têm views; o time não tem acesso ao engajamento dos stories. Views com 0 interações nesse formato é **normal** e não é erro (decisão da usuária, 11/12/2026). Não apontar como problema de qualidade.

**Moedas** nunca são somadas entre si (R$ e €).

**BIC — views de mídia:** coluna "Views Mídia"; se vazia, views totais − views orgânicas. (O Python original não lia isso e o card mostrava 0; foi corrigido.)

**Alertas de qualidade:**
- base parada há mais de 20 dias (último publicado);
- linhas com views e sem data (BIC);
- conteúdos publicados desde 01/10/26 sem link (listar até 4: "dd/mm título");
- Shark: vídeos "Publicado" com data futura;
- CTT: atingido de views da aba difere > 2% da soma do **TikTok** na base de 2026;
- Shark: soma das impressões lineares difere > 2% do atingido da aba META;
- Guaraná: "sem meta registrada na base" (nível alto).

---

## 5. Como ler cada base

Ler sempre **pelo nome do cabeçalho** (linha 1), ignorando espaços extras e sem diferenciar maiúsculas. **Nunca** por posição fixa de coluna. As abas são achadas pelo começo do nome, porque o time renomeia toda semana ("atualizado dia …").

Na API do Sheets, usar `spreadsheets.get` com `includeGridData` e `fields` só com `effectiveValue` (e `hyperlink` no Shark), ou `spreadsheets.values.batchGet` com `valueRenderOption=UNFORMATTED_VALUE` e `dateTimeRenderOption=SERIAL_NUMBER`. Datas vêm como **número serial** (dias desde 30/12/1899) → converter em UTC para `AAAA-MM-DD`. Pedir só as colunas usadas, em faixas abertas (`'ABA'!A2:F`).

| id | Aba de dados | Colunas (nome do cabeçalho → campo) | Abas de meta |
|---|---|---|---|
| bic | igual a `BASE` | Data, Plataforma, Formato Criativo→formato, Campanha→editoria, Creator Nome→creator, Titulo/Legenda→titulo, Link, Views Totais, Engajamento Total, Views Orgânicas, Engajamento Orgânico, Views Mídia, Investimento (R$) | `META` (A1:K30): linha de meses (MAIO…DEZEMBRO); blocos com rótulo TOTAL/Youtube/Instagram/TikTok na col. A, com Orgânico e Pago nas 2 linhas de baixo; ano pelo título "PROJEÇÃO VIEWS 2026" |
| fula, os | começa com `dados |`; **OS desde 14/12/2026: igual a `DADOS`** (a planilha foi reorganizada e ficou só com as abas `DADOS` e `META`; o painel aceita os dois nomes) | Data de publicação, Ano (corrige o ano da data), Tema de Vídeo (ou Legenda)→titulo, Link, Creator, Editoria, Visualizações, **1º** "Engajamento", Visualizações Orgânicas, e o engajamento orgânico é a **coluna logo depois** de Visualizações Orgânicas (há 3 colunas "Engajamento"). Plataforma fixa TikTok, formato "Vídeo". Linha 2 é de totais (sem data → ignorar) | começa com `meta | atualizado` ou igual a `META` (OS, desde 14/12/2026) (A1:N40; cuidado: existe "meta popup | em aprovação" na OS). Procurar na linha: célula "Awareness" e, 3 colunas depois, "views mensal" → valor 2 colunas depois; "Engajamento" + "interações mensal": 1ª ocorrência = meta antiga, 2ª = Nova Projeção |
| ctt | igual a `Base de Dados` | Data, Plataforma, Formato da campanha (vazio→"Vídeo"), Editoria (vazio→Nome da Campanha), Creator (ou Nome Influenciador Principal), Legenda/Caption, Link do Post, Visualizações Totais, Engajamento Total, Investimento de mídia, Novos Seguidores | começa com `Meta Banco CTT` (A1:E14): linhas "Métrica | Meta Projeto | Atingido | %" + "Atualizado no dia: …". KPIs "(Superação)" com meta base "(Base)" |
| freeport | igual a `Base de Dados` | Data, Plataforma, Propriedade→formato, Editoria, Nome Influenciador Principal, Legenda/Caption, Link do Post, Visualizações Totais, Engajamento Total | — |
| brit | começa com `Base de Dados` (hoje "Base de Dados ") | Data, Tipo de Post→formato, Editoria, Creator, Legenda/Caption, Link do Post (vazio → `https://www.youtube.com/watch?v=<Codigo do Post>`), Visualizações Totais, Engajamento Total, Visualizações Orgânicas, Engajamento Orgânico, Novos Seguidores. Plataforma YouTube | começa com `Metas | Brit` (A1:J30; lê a tabela "Resultados 2025+2026" das colunas G:J); renomear "Engajamento orgânico"→"Eng. orgânico" |
| est | começa com `Base de Dados` (hoje "Base de Dados - ATT até 31/10") | Data, Tipo de Post, Editoria, Nome Influenciador Principal, Legenda/Caption, Link do Post, Visualizações, Engajamento, Visualizações Orgânicas, Engajamento Orgânico, Inscritos. Plataforma YouTube | começa com `Meta | Est` (A1:E10); nomes: Visualizações→"Views orgânicas", Interações→"Engajamento orgânico" (no card aparece "Engajamento org."; mudança de 11/12/2026) |
| shark | começa com `VÍDEOS` | Data de publicação, Título, Formato (também vai para editoria), Status (só "Publicado"), **Vídeo** (texto "Clique aqui" com o link no **hyperlink** da célula), Visualizações, **Impressões Miniatura + Impressões Anúncios** (aceitar o antigo "Impressões"), Engajamento, Inscritos | começa com `META` (A1:H13) |
| gua | igual a `BASE` (cuidado: existem "BASE_STORY" e "BASE OLD"). Carrossel/imagem vêm **sem views e com engajamento**: contam como publicados (decisão da usuária, 11/12/2026) | Data (só ≥ 2026), Plataforma/Rede, Tipo de Post→formato, Nome da Campanha→editoria, Nome do Influenciador Principal (cabeçalho tem espaço no fim), Legenda/Caption, Link do Post, Visualizações Totais, Engajamento Total, Visualizações Orgânicas, Engajamento Orgânico, Tamanho do Influenciador→tam | — |

Data de alteração de cada planilha: Drive `files.get(fileId, fields=modifiedTime, supportsAllDrives=true)` → hora de São Paulo.

**Contrato do JSON** (o mesmo que o template espera):
```
{ contas: [{ id, nome, sigla, cor, moeda, redes, tipo_meta: 'mensal'|'projeto'|'nenhuma', kpi_nome, corte, drive_mod,
             invest_mes?, periodo, fonte, nota, base_url,
             projeto?: { ini, fim, atualizado, kpis: [{ nome, meta, atingido, fonte: 'base'|'aba', meta_base }] } }],
  rows:   [{ conta, data, plat, formato, editoria, creator, titulo, link, status, views, eng, vorg, eorg, vpago, invest, impr, seg }],
  metas:  [{ conta, mes: 'AAAA-MM', plat: 'Todas'|'YouTube'|'Instagram'|'TikTok', metrica: 'views'|'eng'|'seg'|'taxa'|'vorg'|'vpago', valor }],
  issues: [{ conta, nivel: 'alto'|'médio'|'baixo', texto }],
  falhas: [{ id, texto }],            // bases que não puderam ser lidas
  lidoEm: '2026-12-01T13:05:00Z' }
```
Títulos com até 90 caracteres (sem quebra de linha); plat 30; formato 30; editoria 40; creator 40.

**Segurança no HTML:** todo texto vindo das planilhas é escapado (`& < > " '`) antes de entrar no HTML; link só se começar com `https://`. Uma base que falhar vira um card "Não foi possível ler" com o motivo, sem derrubar as outras.

---

## 6. O visual (aprovado — "Estilo B · Grade" com luz no hover)

Base: `referencia/painel_artefato_atual.html` (funções de render), com a identidade da Snack por cima (10/12/2026). Resumo das decisões:

**Identidade** — guia da Snack, aplicado em 10/12/2026 (aprovado pela usuária). **As cores de cada marca (PAL) não mudam.**
- Nome "Painel de Marcas", símbolo da Snack: triângulo de play **roxo `#4F12E0`** no claro e **amarelo `#F0D20A`** no escuro (o laranja foi aposentado pelo guia: não usar laranja).
- Paleta: off-white `#F5F3ED` (fundo), preto `#111111` (texto e linha do cabeçalho), roxo `#4F12E0` (destaque, botão "Atualizar dados", barras do detalhe), amarelo `#F0D20A` (pílula do mês, marcadores). Apoio: lilás `#8F66FA` (destaque no escuro), lavanda `#EDE7FF` (caixas de apoio), roxo profundo `#1E0866` (foi o fundo do modo escuro até 11/12/2026; hoje o escuro é preto/chumbo).
- Fontes (arquivos em `public/fonts`, servidos pelo próprio site, licença OFL em `public/fonts/LICENCAS.txt`): **Inter Tight Black** em manchetes e números (tracking −3% a −5%, entrelinha ~0,95); **Inter** no texto; **JetBrains Mono** só em rótulos `< ASSIM >`, `>>`, contadores, datas e legendas.
- Cores de status (verde/amarelo/vermelho) continuam as mesmas.
- Modo claro (padrão) e escuro, com botões ☾/☀ e escolha salva no navegador. **Escuro = preto/chumbo** (fundo `#111111`, cards `#1C1C1F`, caixas `#26262B`), aprovado em 11/12/2026 no lugar do roxo profundo, que cansava a leitura. O bloco de CSS "identidade Snack" fica no fim do `<style>` do `index.html`.

**Cabeçalho**: logo, título, pílula do período, seletor rotulado **"Período"** (meses + "2026 · ano todo"), botão **"Atualizar dados"** (ícone gira enquanto lê), tema. Abaixo: carimbo "Lido das planilhas em dd/mm hh:mm · conteúdo até: …" e legenda de cores.

**Cards** (3 colunas; 2 abaixo de 1100px; 1 abaixo de 640px)
- Cantos bem arredondados, sombra suave tingida com a cor do cliente, círculo decorativo no canto.
- **Hover:** o card sobe 4px e "acende" com luz por baixo na cor do cliente (mais clara e saturada, via `oklch(from var(--c) …)`), no claro e no escuro. Sem animação com "reduzir movimento".
- Selo de atualização: "Conteúdo até dd/mm · há N dias" + "Planilha alterada dd/mm hh:mm".
- Blocos numerados (01, 02) com linhas de KPI em pílulas: nome · realizado / meta · barra (preenchimento + tracinho do "esperado hoje") · pacing; placar "X de Y no ritmo".
- **Meta do mês e do período** (Fula, Oliveira da Serra, CTT): card mostra **só a meta do mês**; período fica no pop-up.
- **Só período** (Shark, Britânia, Estácio): card mostra o período com datas com ano, dias que faltam e % do tempo.
- **Sem meta** (Via Outlet, Guaraná): views do período e interações, com variação vs mês anterior, e **Top 3 mais engajados** do período (legenda com link ↗, interações e rede), aprovado em 11/12/2026.
- **Números reduzidos** ("791 mil", "2,34 mi") mostram o valor completo ao passar o mouse (`fmt` → `<span data-full>`; nos gráficos SVG usar `fmtTxt`).
- **Aviso** numa pílula amarela clara e arredondada (desde 11/12/2026; antes era texto em itálico), abaixo do carimbo. Embaixo dela, a legenda das cores **à esquerda** com o título "Cor das metas · ritmo até hoje:" (as cores são do ritmo das metas, não da data de postagem; na legenda são traços alongados, para não confundir com as bolinhas de "conteúdo até"). Primeiro texto do aviso, abaixo do carimbo "Lido das planilhas…" (texto da usuária, 11/12/2026): "Este painel é atualizado a partir das bases de dados internas de cada cliente e podem ser diferentes do que aparece direto nas plataformas. Por isso, consulte o time de Inteligência antes de compartilhar qualquer dado com o cliente."
- **Redes** no cabeçalho do card aparecem todas, em até 2 linhas; o nome da marca não quebra.
- Rodapé: "N conteúdos no mês · views ▲x% vs mês ant." e "ver detalhe →".

**Tudo reage ao filtro de período**: cards, tabela, pop-up, top 5 e médias.

**Pop-up de cada marca** (gaveta lateral, até 760px)
- **Sempre abre no topo.** Fecha com Esc, botão ou clique fora.
- Barras de meta **enchem com animação** (~0,7 s, uma depois da outra); respeita "reduzir movimento".
- Ordem: 1) Atualização (último publicado, última alteração no Drive, data da meta, nota e, por último, "Base de dados · **Ver base ↗**"); 2) Metas do mês (caixas: realizado, meta, esperado até o corte, ritmo, precisa por dia, comparação com mês anterior; CTT tem caixa de taxa de engajamento); 3) Metas do período (acumulado, projeção no fim, meta base); 4) Por plataforma (BIC); 5) Histórico mensal (barras + linha da meta; mês parcial mais claro); 6) Conteúdo (views por editoria/formato/campanha e por plataforma); 7) **Top 5** com seletor Views/Interações e filtro de plataforma; todo título com link ↗, sem link → etiqueta "sem link na base"; 8) **Médias da marca** (4 destaques + tabela por plataforma); 9) Qualidade da base.
- **Top 5 creators do ano** (Britânia, Guaraná e Banco CTT; 11/12/2026), depois do Top 5 conteúdos: soma por creator dos conteúdos publicados no ano do período escolhido. Botões **Views / Engajamento** (ordem), filtro de **plataforma** (quando a marca tem mais de uma) e, no Guaraná, de **tamanho do influenciador** (P/M/G/GG, coluna "Tamanho do Influenciador"). Colunas: conteúdos, views totais, engajamento total, taxa = engajamento ÷ views (só conteúdos com views). Nomes iguais com acento/maiúscula/espaço diferentes são juntados; "Sem influenciador", "Institucional" e linhas sem creator ficam de fora. **Banco CTT** (11/12/2026): só TikTok, ranking pela **média de views / média de engajamento** por conteúdo (sem totais). **Guaraná**: totais + colunas de média de views e média de engajamento. Média de views = views ÷ conteúdos com views; média de engajamento = engajamento ÷ conteúdos (config em `CR_CFG` no index.html). O **Top 5 conteúdos** do CTT também é só TikTok (usa `meta_plat`). Creator: Britânia `Creator`, Guaraná `Nome do Influenciador Principal `, CTT `Creator` (corrigido em 11/12/2026; antes procurava `Nome Influenciador Principal` e vinha vazio).
- A seção "Calendário do mês ainda sem resultado" foi **removida** a pedido do usuário. Não recriar.

**Tabela "Pacing por conta"**: mesma regra (meta do mês quando existe; "período no detalhe").

**"Qualidade dos dados e notas de leitura"**: bloco que abre e fecha, **fechado por padrão**, com seta grande em botão redondo.

---

## 7. Passo a passo para o Claude Code

1. Criar o repositório com a estrutura da seção 2. Copiar os arquivos de referência para `referencia/`.
2. `lib/config.js`: BASES, NOMES, SIGLAS, PAL (cores), CONFIG.
3. `lib/google.js`: cliente autenticado (Sheets + Drive, só leitura).
4. `lib/consolidar.js`: portar `SPECS` de `referencia/consolidacao_referencia.js` (funções `lerBase`, `addRow`, `tabMetaProjeto`, `specPT`, regras de alerta). Trocar o `pedir(...)`/conector do Claude por chamadas à API do Google. Ler as 9 bases **em paralelo**; falha numa base vai para `falhas`.
5. `api/dados.js`: monta o JSON da seção 5 com cache de 10 min e `?atualizar=1`.
6. `public/index.html`: a partir de `referencia/painel_artefato_atual.html`, **remover** tudo que é do Claude (`claude.use`, conector, retrato em `db`, `user`) e trocar por `fetch('/api/dados')`, com estado "Carregando…", erro com botão "Tentar de novo" e botão "Atualizar dados" → `/api/dados?atualizar=1`. Manter CSS e funções de render idênticos.
7. Login: `lib/auth.js` + `api/sessao.js` + tela de login no `index.html` (10/12/2026). Sem `middleware.js`.
8. Testes (seção 9): `npm test`. Números ao vivo: `npm run conferir` (precisa de `.env.local`).
9. Rodar local com `vercel dev`, conferir com o usuário, depois `vercel --prod`. Configurar as variáveis de ambiente na Vercel **antes** do deploy.
10. Entregar ao usuário: a URL e como dar acesso a uma planilha nova (compartilhar com o e-mail da conta de serviço).

### Repositório e deploy
- Repositório **público** no GitHub: `marianamenezes-snack/dash-marcas`, branch `main` (público por decisão da usuária, 01/12/2026).
  Por ser público: a chave da conta de serviço **nunca** entra no repositório (fica só na Vercel e em `.env.local`), e nenhum dado de conteúdo das marcas vai para o código.
- Commits em português. Commit e push na `main` quando a usuária pedir.
- `referencia/` (tem dados de clientes) e `.env*` ficam fora do git; `.vercelignore` também tira `referencia/`, `test/`, `scripts/` e este arquivo do deploy.

---

## 8. Como adicionar ou mudar uma marca

1. Adicionar em `BASES` (id, ID da planilha, gid), `NOMES`, `SIGLAS`, `PAL`.
2. Criar a `SPEC` em `lib/consolidar.js`: aba de dados (igual/começa com), colunas pelo cabeçalho, abas de meta e a função `consolidar`.
3. Compartilhar a planilha com a conta de serviço.
4. Rodar os testes.

---

## 9. Testes e conferência

- **Planilhas falsas**: montar grades com os cabeçalhos reais (seção 5) e checar que a página e a API não quebram, inclusive com base sem acesso, aba não encontrada e coluna faltando.
- **Números de referência (dados de 27/11/26)**, que a versão do Claude reproduziu exatamente:
  - Shark (formato antigo, só "Impressões"): impressões lineares 32.818.045 de 55.000.000.
  - Fula, período: 8.066.800 views · 34.369 eng. (de 9.230.769 / 50.824); corte 16/11.
  - Oliveira da Serra, período: 4.736.053 views · 16.843 eng.; corte 23/11.
  - CTT período (aba): 12.900.000 views · 68.239 eng. · 2.800 seg.
  - Britânia (aba): view total 24.410.568; Estácio (aba): 105.273 views orgânicas.
  - Shark em 30/11/26 (novo formato): atingido na aba META = 42.763.171 (36.527.976 miniatura + 6.235.195 anúncios). A soma da base deve bater com isso (±2%).
- Conferir com o usuário os números ao vivo antes do deploy de produção.

---

## 10. Automação das bases (Apps Script) — contexto, fora deste repositório

Os scripts ficam em **Extensões → Apps Script** de cada planilha, rodam com a conta **@redesnack**, e registram cada execução nas abas ocultas `_log_youtube` / `_log_tiktok`. Serviços avançados: YouTube Data API v3 e YouTube Analytics API. Datas gravadas como número serial no fuso de São Paulo; gravação em bloco por coluna, preservando fórmulas.

**Padrão do YouTube:** todo dia 6h–7h, vídeos dos últimos 60 dias (Britânia e Guaraná: 90) + linhas novas coladas pelo time; toda segunda 8h–9h, números públicos de todos os vídeos da base.

| Marca | Arquivo | Como funciona | Analytics |
|---|---|---|---|
| BIC | `BIC_youtube_v10.txt` | Parte do canal; cria linhas copiando formato/validações; mídia × orgânico pelo Analytics | ✅ |
| Britânia | `Britania_youtube_v3.txt` | Parte do canal; casa pelo código do vídeo (col. H) | ❌ (`USAR_ANALYTICS=false`) |
| Estácio | `Estacio_youtube_v6.txt` | Parte da base (links na col. E) | ❌ |
| Shark Tank | `SharkTank_youtube_v3.txt` | Só linhas com link + Status "Publicado"; lê o link escondido no "Clique aqui"; completa data/mês/ano/título | ❌ (impressões dependem do time) |
| Guaraná | `Guarana_youtube_tiktok_v15.txt` | YouTube: canal Coisa Nossa + links colados; TikTok só pelos links da base via Apify `apidojo~tiktok-scraper` (US$ 0,0003/post), diário 14 dias + segunda até 30 dias | ❌ |

Funções-padrão: `previa`, `atualizarBase`, `atualizarTudoSemanal` (Guaraná: `atualizarYouTubeSemanal`), `criarGatilhoDiario` (Guaraná: `criarGatilhos`), `testeAnalytics`.

Aprendizados: nenhum scraper lista os posts próprios do @guarana no TikTok (o time cola o link; `TT_BUSCAR_PERFIL = false`). Analytics exige **Administrador na Conta de Marca** do canal ("Visualizador" do Studio devolve Forbidden).

**Meta (Instagram/Facebook do Guaraná), em andamento:** Graph API v26.0 com o app do usuário; token de Página do Guaraná em `META_TOKEN`; permissões `pages_show_list`, `pages_read_engagement`, `instagram_basic`, `instagram_manage_insights`. Próximo: gerar o token marcando a Página e o Instagram do Guaraná, rodar `testeMeta` (`Guarana_meta_teste_v2.txt`) e montar a coleta no mesmo padrão (diário 60 dias + segunda com a base toda). A Meta descontinuou várias métricas de alcance/impressões em 2026: usar só o que o teste mostrar que funciona.

---

## 11. Pendências em aberto

1. Meta/Guaraná: terminar o token, rodar `testeMeta`, montar o script de Instagram + Facebook.
2. Acesso ao Analytics do YouTube: pedir aos clientes de Britânia, Estácio, Guaraná e Shark Tank.
3. ~~Fula e Oliveira da Serra~~: metas corrigidas pela usuária em 07/12/26 (ver 3.1).
4. Britânia e Guaraná: YouTube diário ainda com janela de 90 dias (o usuário pode querer 60).
5. Shark Tank: linhas 24, 144, 145, 274 e 275 estão "Publicado" mas o YouTube não devolve esses vídeos. Revisar com o time. Confirmar se a meta de impressões continua só para "Shark Tank Linear".
6. BIC: 4 stories publicados desde out/26 sem link na base.
7. Metas novas do Guaraná (Guaraná Fibras, Carnaval, Copa feminina) quando existirem.
8. BIC: a base mudou para a planilha nova em 11/12/2026. O script do YouTube (`BIC_youtube_v10`) estava instalado na planilha **antiga** (que tem a aba `_log_youtube`); a nova não tem essa aba. Confirmar se a automação foi instalada na planilha nova.
9. Revisão de 11/12/2026 (o time vai olhar na planilha): BIC com 7 Shorts do YouTube com views e sem engajamento (jul–nov/26) e 3 vídeos com link repetido; Guaraná com 14 posts do Instagram de julho com interações muito maiores que as views, 1 post repetido e 6 posts com views e sem engajamento.
10. **Aguardando resposta da usuária** (11/12/2026): ela vai confirmar com o time se as views dos **Stories Orgânicos da BIC** entram no cálculo da taxa de engajamento (hoje entram, com 0 interações, e puxam a taxa para baixo). Não mudar até ela responder.
