import { createHmac, randomBytes, randomUUID } from 'node:crypto';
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
const settled = [];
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
    if(rpc==='csv_finish_editorial_attempt'){
      const snapshot=await db.query('select balance from csv_credit_wallets where user_id=$1',[userId]);
      const completed=await db.query('select completed_scenes from csv_editorial_projects where user_id=$1',[userId]);
      settled.push({kind:JSON.parse(Buffer.concat(chunks).toString()).p_kind,committed:rows[0].value,balance:snapshot.rows[0].balance,
        completed:completed.rows[0]?.completed_scenes??0});
      await writeFile('tmp/cliente-2d/carteira.json',JSON.stringify(settled));
    }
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

const providerFetch=globalThis.fetch;
const calls=[];
const recorded=process.env.CSV_ART_RUN_MODE==='gravado';
globalThis.fetch=async(input,options)=>{
  const url=new URL(typeof input==='string'?input:input.url??input.href);
  if(url.origin==='https://generativelanguage.googleapis.com'){
    if(options?.method!=='POST'||!url.pathname.endsWith(':generateContent'))throw Error('Chamada fora da prova editorial.');
    const sent=JSON.parse(options.body);
    const images=sent.contents?.[0]?.parts?.filter(part=>part.inlineData)?.length??0;
    const stage=images?'animation':'artwork';
    if(calls.some(call=>call.stage===stage)||calls.length>=2)throw Error('Uma chamada de Gemini por etapa.');
    const call={stage,images,status:0};
    calls.push(call);
    try{
      const response=recorded?Response.json({candidates:[{
        finishReason:'STOP', content:{parts:[{text:await readFile(`scripts/cliente-2d-qa/gemini-${stage}-gravado.json`,'utf8')}]},
      }]}):await providerFetch(input,options);
      call.status=response.status;
      if(response.ok){
        const data=await response.clone().json();
        const content=data.candidates?.[0]?.content?.parts??[];
        const answer=content.filter(part=>typeof part.text==='string'&&!part.thought).map(part=>part.text).join('');
        await writeFile(`tmp/cliente-2d/gemini-${stage}.json`,answer);
      }
      return response;
    }finally{
      await writeFile('tmp/cliente-2d/provider.json',JSON.stringify({real:!recorded,calls}));
    }
  }
  if(url.hostname!=='127.0.0.1'&&url.hostname!=='localhost')throw Error('Destino externo fora da prova.');
  return providerFetch(input,options);
};
