import BizError from '../error/biz-error';
const KV_TOKEN='cf_api_token_enc_v1';
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a)));
const unb64=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));
async function key(c){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('cloud-mail-cf:'+(c.env.jwt_secret||'')));return crypto.subtle.importKey('raw',h,'AES-GCM',false,['encrypt','decrypt'])}
async function saveToken(c,token){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(c),new TextEncoder().encode(token));await c.env.kv.put(KV_TOKEN,JSON.stringify({iv:b64(iv),ct:b64(ct)}))}
async function loadToken(c){const raw=await c.env.kv.get(KV_TOKEN);if(!raw)return '';try{const o=JSON.parse(raw);const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(o.iv)},await key(c),unb64(o.ct));return new TextDecoder().decode(pt)}catch{return ''}}
function assertAdmin(c){const u=c.get('user');if(!u||u.email!==c.env.admin)throw new BizError('只有管理员可以接入域名',403)}
function cleanDomain(d){d=String(d||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'').replace(/^@+/,'').replace(/\.$/,'');if(!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(d))throw new BizError('域名格式不正确，例如 example.com');return d}
async function cf(token,path,opts={}){const r=await fetch('https://api.cloudflare.com/client/v4'+path,{...opts,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(opts.headers||{})}});let j=null;try{j=await r.json()}catch{} if(!r.ok||j?.success===false){let msg=(j?.errors||[]).map(e=>e.message).join('; ')||('Cloudflare API '+r.status);if(/authentication error/i.test(msg)){if(path.includes('/email/routing/dns'))msg='当前令牌缺 Zone Settings Edit 权限，启用不了 Email Routing。点上方蓝色按钮建一枚权限预填好的新令牌，粘贴保存后再点正式接入（能扫出域名只说明有 Zone Read，不够接入）';else if(path.includes('/email/routing/rules'))msg='当前令牌缺 Email Routing Rules Edit 权限，改不了收件规则。点上方蓝色按钮建一枚权限预填好的新令牌，粘贴保存后再点正式接入';else if(path.startsWith('/zones'))msg='当前令牌缺 Zone Read 权限或未包含该域名。点上方蓝色按钮建一枚权限预填好的新令牌，粘贴保存后再试'}throw new Error(msg)} return j}
const svc={
 async status(c){assertAdmin(c);const t=await loadToken(c);const custom=(await c.env.kv.get('custom_domains')||'').split(',').filter(Boolean);return {tokenConfigured:!!t,customDomains:custom,workerName:'cloud-mail',permissions:['Zone Read','Zone Settings Edit','Email Routing Rules Edit','DNS Edit（可选，补 DMARC 等记录时）']}},
 async saveToken(c,p){assertAdmin(c);const token=String(p?.token||'').trim();if(token.length<20)throw new BizError('令牌太短，请粘贴完整的 Cloudflare API Token');await saveToken(c,token);return {tokenConfigured:true}},
 async clearToken(c){assertAdmin(c);await c.env.kv.delete(KV_TOKEN);return {tokenConfigured:false}},
 async scan(c){
  assertAdmin(c);const token=await loadToken(c);
  if(!token)return {tokenConfigured:false,zones:[],message:'尚未保存令牌：保存令牌后自动扫描域名'};
  let envDomains=[];try{envDomains=typeof c.env.domain==='string'?JSON.parse(c.env.domain):(c.env.domain||[])}catch{envDomains=[]}
  const custom=(await c.env.kv.get('custom_domains')||'').split(',').map(s=>s.trim()).filter(Boolean);
  const joined=new Set([...envDomains,...custom].map(s=>String(s).replace(/^@/,'').toLowerCase()));
  const zones=[];let page=1,totalPages=1;
  try{do{
   const z=await cf(token,`/zones?per_page=50&page=${page}&order=name&direction=asc`);
   totalPages=z.result_info?.total_pages||1;
   for(const x of (z.result||[]))zones.push({id:x.id,name:x.name,status:x.status,account:x.account?.name||'',joined:joined.has(String(x.name).toLowerCase())});
   page++;
  }while(page<=totalPages&&page<=20)}catch(e){throw new BizError('扫描域名失败：'+e.message+'。请确认该令牌含 Zone Read 权限（正式接入还需 Zone Settings Edit、Email Routing Rules Edit）',400)}
  zones.sort((a,b)=>(a.joined===b.joined?a.name.localeCompare(b.name):a.joined?1:-1));
  return {tokenConfigured:true,zones,total:zones.length,joinedCount:zones.filter(z=>z.joined).length};
 },
 async onboard(c,p){
  assertAdmin(c);const domain=cleanDomain(p?.domain);const dryRun=p?.dryRun!==false;const steps=[];
  const token=String(p?.token||'').trim()||await loadToken(c);
  if(p?.token&&p?.saveToken)await saveToken(c,String(p.token).trim());
  if(!token){steps.push({name:'检查令牌',ok:false,detail:'未保存令牌：请先在上方填入 Cloudflare API Token 并保存'});return {domain,dryRun,ok:false,steps,note:'发信仍走 Resend：新域名发信需在 Resend 验证该域名并在系统设置填对应 Resend Token。'}}
  steps.push({name:'检查令牌',ok:true,detail:'令牌已配置（不回显）'});
  let zone;
  try{const z=await cf(token,'/zones?name='+encodeURIComponent(domain));zone=(z.result||[]).find(x=>x.name===domain)||(z.result||[])[0];if(!zone)throw new Error('该令牌下找不到这个 Zone：请确认域名已添加到 Cloudflare 且令牌包含该域名');steps.push({name:'查找 Zone',ok:true,detail:zone.name+'（'+zone.status+'）'})}
  catch(e){steps.push({name:'查找 Zone',ok:false,detail:e.message});return {domain,dryRun,ok:false,steps}}
  if(dryRun){
   try{const s=await cf(token,`/zones/${zone.id}/email/routing`);steps.push({name:'读取 Email Routing 状态',ok:true,detail:'enabled='+!!s.result?.enabled+' status='+(s.result?.status||'-')})}catch(e){steps.push({name:'读取 Email Routing 状态',ok:false,detail:e.message})}
   try{const ca=await cf(token,`/zones/${zone.id}/email/routing/rules/catch_all`);const acts=(ca.result?.actions||[]).map(a=>a.type+':'+(a.value||[]).join(',')).join(' ');steps.push({name:'读取 catch-all',ok:true,detail:'enabled='+!!ca.result?.enabled+' '+(acts||'无动作')})}catch(e){steps.push({name:'读取 catch-all',ok:false,detail:e.message})}
   steps.push({name:'干跑结束',ok:true,detail:'未改任何 DNS / 路由。确认无误后点「正式接入」。'});
   return {domain,dryRun,ok:steps.every(s=>s.ok),steps,note:'发信仍走 Resend：新域名发信需在 Resend 验证该域名并填对应 Resend Token。'};
  }
  try{await cf(token,`/zones/${zone.id}/email/routing/dns`,{method:'POST'});steps.push({name:'启用 Email Routing（自动配 MX/SPF）',ok:true,detail:'已启用'})}
  catch(e){ // already enabled may error; verify settings
   try{const s=await cf(token,`/zones/${zone.id}/email/routing`);if(s.result?.enabled)steps.push({name:'启用 Email Routing（自动配 MX/SPF）',ok:true,detail:'此前已启用'});else throw e}catch{steps.push({name:'启用 Email Routing',ok:false,detail:e.message});return {domain,dryRun,ok:false,steps}}
  }
  try{await cf(token,`/zones/${zone.id}/email/routing/rules/catch_all`,{method:'PUT',body:JSON.stringify({name:'cloud-mail catch-all',enabled:true,matchers:[{type:'all'}],actions:[{type:'worker',value:['cloud-mail']}]})});steps.push({name:'catch-all → cloud-mail Worker',ok:true,detail:'全部收件转到本邮箱系统'})}
  catch(e){steps.push({name:'catch-all → cloud-mail Worker',ok:false,detail:e.message});return {domain,dryRun,ok:false,steps}}
  const cur=(await c.env.kv.get('custom_domains')||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!cur.includes(domain)){cur.push(domain);await c.env.kv.put('custom_domains',cur.join(','))}
  steps.push({name:'加入可用域名列表',ok:true,detail:domain+' 已可建邮箱'});
  return {domain,dryRun,ok:true,steps,customDomains:cur,note:'收信已接入。发信仍走 Resend：请在 Resend 验证 '+domain+' 并在系统设置填该域名 Resend Token 后才能用该域名发信。'};
 }
};
export default svc;
