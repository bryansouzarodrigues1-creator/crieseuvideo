import { createHmac, createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const qaRequire = createRequire(process.env.CSV_QA_DEPS + '/package.json');
const { PGlite } = qaRequire('@electric-sql/pglite');
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users(id uuid primary key);
  create table csv_payment_orders(
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id), request_id uuid not null, sku text not null,
    amount_cents integer not null, credit_count integer not null, state text not null default 'creating',
    provider_qr_id text unique, provider_payment_id text unique, qr_payload text, expires_at timestamptz,
    paid_at timestamptz, created_at timestamptz not null default now(), unique(user_id, request_id)
  );
  create table csv_credit_wallets(
    user_id uuid primary key references auth.users(id), balance integer not null check(balance >= 0),
    updated_at timestamptz not null default now()
  );
  create table csv_credit_ledger(
    id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
    order_id uuid references csv_payment_orders(id), entry_type text not null, delta integer not null,
    source_key text not null unique
  );
  create table studio_ai_state(
    id text primary key, status_code integer not null, message text not null, kind text not null,
    updated_at timestamptz not null default now()
  );
`);
await db.exec(await readFile('scripts/setup-paid-editorial.sql', 'utf8'));
const userId = randomUUID();
const orderId = randomUUID();
await db.query('insert into auth.users values ($1)', [userId]);
await db.query(`
  insert into csv_payment_orders(id, user_id, request_id, sku, amount_cents, credit_count, state, paid_at, environment)
  values ($1, $2, gen_random_uuid(), 'intro-2d', 100, 3, 'paid', now(), 'sandbox')
`, [orderId, userId]);
await db.query('insert into csv_credit_wallets(user_id,balance) values ($1,3)', [userId]);
await db.query(`
  insert into csv_credit_ledger(user_id,order_id,entry_type,delta,source_key)
  values ($1,$2,'purchase',3,'isolated-qa-confirmation')
`, [userId, orderId]);

const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'cliente-teste@example.invalid',
  app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: {}, created_at: new Date().toISOString() };
const exp = Math.floor(Date.now()/1000) + 3600;
const enc = (json) => Buffer.from(JSON.stringify(json)).toString('base64url');
const jwt = enc({alg:'HS256',typ:'JWT'}) + '.' + enc({sub:userId,exp,aud:'authenticated',role:'authenticated'});
const accessToken = jwt + '.' + createHmac('sha256', randomBytes(32)).update(jwt).digest('base64url');
const session = { access_token: accessToken, refresh_token: 'qa-session-only', token_type: 'bearer',
  expires_at: exp, expires_in: 3600, user };

await mkdir('tmp/cliente-2d', {recursive:true});
await writeFile('tmp/cliente-2d/session.json', JSON.stringify(session), {mode:0o600});
const rpcs = new Set(['csv_editorial_access','csv_begin_editorial_attempt','csv_finish_editorial_attempt']);

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:4319');
  res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:4186');
  res.setHeader('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info, x-supabase-api-version');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Content-Type', 'application/json');
  const respond = (status, value) => { res.statusCode = status; res.end(JSON.stringify(value)); };
  if (req.method === 'OPTIONS') return respond(204, null);
  if (url.pathname === '/auth/v1/user') {
    return req.headers.authorization === 'Bearer ' + accessToken
      ? respond(200, user) : respond(401, {message:'Sessão de teste inválida.'});
  }
  if (req.headers.apikey !== 'qa-service-role-local-only') return respond(403, {message:'Somente o servidor de teste.'});
  if (url.pathname === '/rest/v1/csv_payment_orders') return respond(200, []);
  const rpc = url.pathname.split('/').at(-1);
  if (!rpcs.has(rpc)) return respond(404, {message:'Rota de teste sem suporte.'});
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const args = Object.entries(JSON.parse(Buffer.concat(chunks).toString()));
    if (args.some(([key]) => !/^p_[a-z_]+$/.test(key))) throw new Error('Parâmetro inválido.');
    const parameters = args.map(([key],i) => key + ' => $' + (i+1)).join(', ');
    const { rows } = await db.query('select public.'+rpc+'('+parameters+') as value', args.map(([,v]) => v));
    return respond(200, rows[0].value);
  } catch (error) {
    console.error('Banco isolado:', error.message);
    return respond(500, {message:'Falha na base de homologação.'});
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(4319, '127.0.0.1', resolve);
});

const providerFetch = globalThis.fetch;
const providerCalls = [];
globalThis.fetch = async (input, options) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? input.href);
  if (url.origin === 'https://generativelanguage.googleapis.com') {
    if (options?.method !== 'POST' || !url.pathname.endsWith(':generateContent')) {
      throw new Error('A prova só usa geração editorial do Gemini.');
    }
    const sent = JSON.parse(options.body);
    const imageCount = sent.contents?.[0]?.parts?.filter(part => part.inlineData)?.length ?? 0;
    const stage = imageCount ? 'review' : 'direction';
    const replay=process.env.CSV_QA_CASE==='copo';
    const allowed=stage==='review'?1:replay?1:2;
    if (providerCalls.filter(call => call.stage === stage).length >= allowed) {
      throw new Error('A prova limita a direção por bloco e a revisão visual ao primeiro bloco.');
    }
    const recorded=replay;
    const call = {stage, imageCount, status:0, sequence:providerCalls.length+1, source:recorded?'recorded-gemini':'live-gemini'};
    providerCalls.push(call);
    try {
      let response;
      if(recorded) {
        const content=await readFile(stage==='review'?'scripts/cliente-2d-qa/gemini-review-recorded.json':'scripts/cliente-2d-qa/gemini-recorded.json','utf8');
        const sha=createHash('sha256').update(content).digest('hex');
        const expected=stage==='review'?'92c1d8086aa81d4275e45396599e1e263a9d178c59ca8a685ce942f70daf036b':'9adeb4636efa4300144785d7e0a7299b805140b2a37b5b609468822324cf679d';
        if(sha!==expected)throw Error('A resposta registrada do Gemini não confere.');
        response=Response.json({candidates:[{content:{parts:[{text:content}]},finishReason:'STOP'}]});
      } else {
        response=await providerFetch(input,options);
      }
      call.status = response.status;
      if (response.ok) {
        const result = await response.clone().json();
        const parts = result.candidates?.[0]?.content?.parts ?? [];
        const scene = parts.filter(part => !part.thought && typeof part.text === 'string').map(part => part.text).join('');
        await writeFile(`tmp/cliente-2d/gemini-${call.sequence}-${stage}.json`, scene);
      }
      return response;
    } finally {
      await writeFile('tmp/cliente-2d/provider.json', JSON.stringify({real:true,calls:providerCalls}));
    }
  }
  if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
    throw new Error('Destino não previsto no teste do cliente: ' + url.origin);
  }
  return providerFetch(input, options);
};
