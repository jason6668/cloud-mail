<template>
  <div class="enhance">
    <div class="card">
      <div class="title">存储用量</div>
      <div class="stats" v-if="stats">
        <span>邮箱 {{ stats.accounts }}</span><span>邮件 {{ stats.total }}</span>
        <span>收 {{ stats.received || 0 }}</span><span>发 {{ stats.sent || 0 }}</span>
        <span>未读 {{ stats.unread || 0 }}</span><span>正文 {{ fmt(stats.bytes) }}</span>
        <span>附件 {{ stats.attCount }} 个 / {{ fmt(stats.attBytes) }}</span>
      </div>
      <el-button size="small" @click="loadStats">刷新统计</el-button>
    </div>
    <div class="card">
      <div class="title">常用回复模板</div>
      <div v-for="(t,i) in prefs.templates" :key="i" class="row">
        <el-input v-model="t.name" placeholder="模板名" class="grow"/>
        <el-button size="small" @click="copyTpl(t)">复制</el-button>
        <el-button size="small" @click="prefs.templates.splice(i,1)">删</el-button>
      </div>
      <el-input v-model="tpl.subject" placeholder="主题" style="margin:6px 0"/>
      <el-input v-model="tpl.text" type="textarea" :rows="3" placeholder="模板正文"/>
      <div class="actions">
        <el-button size="small" @click="addTpl">添加模板</el-button>
        <el-button size="small" type="primary" :loading="saving" @click="save">保存全部</el-button>
      </div>
    </div>
    <div class="card">
      <div class="title">发件人黑名单 / 白名单</div>
      <label>黑名单（邮箱或域名，一行一个，命中拒收）</label>
      <el-input v-model="blockText" type="textarea" :rows="3"/>
      <label>白名单（命中不拦）</label>
      <el-input v-model="allowText" type="textarea" :rows="2"/>
    </div>
    <div class="card">
      <div class="title">自动回复</div>
      <div class="row"><span class="grow">开启（同一发件人每天最多回一次）</span>
        <el-switch v-model="prefs.autoReply.enabled"/></div>
      <el-input v-model="prefs.autoReply.subject" placeholder="自动回复主题" style="margin:6px 0"/>
      <el-input v-model="prefs.autoReply.text" type="textarea" :rows="3" placeholder="自动回复正文"/>
      <div class="actions"><el-button size="small" type="primary" :loading="saving" @click="save">保存全部</el-button></div>
      <p class="hint">批量已读/未读与 eml 导出接口已上线：PUT /email/batchReadState、GET /email/exportEml。</p>
    </div>
    <div class="card cf-card">
      <div class="title">Cloudflare 新域名一键接入</div>
      <p class="hint">新域名先在 Cloudflare 添加为站点（Zone），之后不用再去 Cloudflare 面板：在这里填域名，自动启用 Email Routing、配 MX/SPF、catch-all 转到本邮箱，并加入可用域名。</p>
      <label>Cloudflare API Token {{ cf.tokenConfigured ? '（已保存，不回显；留空沿用）' : '（未保存）' }}</label>
      <el-input v-model="cfToken" type="password" show-password placeholder="粘贴令牌后点保存令牌" autocomplete="off"/>
      <p class="hint">令牌权限：Zone Read、Zone Settings Edit、Email Routing Rules Edit；可选 DNS Edit。只存服务端加密保存，页面不回显。能扫出域名只说明有 Zone Read；正式接入报 Authentication error，就是缺 Zone Settings Edit / Email Routing Rules Edit。</p>
      <div class="actions"><a class="cf-token-link" :href="cfTokenUrl" target="_blank" rel="noopener">点这里建权限预填好的令牌（不用自己勾）</a></div>
      <p class="hint">打开后先确认已登录要接入域名的 Cloudflare 账号，点 Continue to summary → Create Token，复制令牌粘贴到上面保存，再点正式接入。若打开没预填（登录跳转吃参数），登录后再点一次本链接。</p>
      <div class="actions">
        <el-button type="primary" :loading="cfBusy" @click="saveCfToken">保存令牌</el-button>
        <el-button v-if="cf.tokenConfigured" :loading="cfBusy" @click="clearCfToken">删除已存令牌</el-button>
      </div>
      <label>选择域名（保存令牌后自动扫描，不用手打）</label>
      <div class="actions" style="margin:0 0 8px">
        <el-button :loading="cfScanning" :disabled="!cf.tokenConfigured" @click="scanCf">重新扫描域名</el-button>
        <span v-if="cfZones.length" class="hint">扫到 {{ cfZones.length }} 个域名，已接入 {{ cfZones.filter(z=>z.joined).length }} 个，点选自动填入</span>
        <span v-else-if="cf.tokenConfigured && !cfScanning" class="hint">暂未扫到域名，点「重新扫描域名」再试</span>
      </div>
      <div v-if="cfZones.length" class="zone-list">
        <div v-for="z in cfZones" :key="z.id" class="zone-item" :class="{sel:cfDomain===z.name}">
          <button type="button" class="zone-main" @click="pickZone(z)">
            <span class="zone-name">{{ z.name }}</span>
            <span class="zone-meta">{{ z.status }}{{ z.account ? ' · '+z.account : '' }}</span>
          </button>
          <span class="zone-tag" :class="z.joined?'on':'off'">{{ z.joined ? '已接入邮箱' : '未接入' }}</span>
          <el-button v-if="!z.joined" type="primary" class="zone-join" :loading="cfJoining===z.name" :disabled="cfBusy&&cfJoining!==z.name" @click="joinZone(z)">{{ cfJoining===z.name ? '接入中…' : '接入' }}</el-button>
        </div>
      </div>
      <label>新域名（点选自动填入，也可手填）</label>
      <el-input v-model="cfDomain" placeholder="example.com" autocomplete="off"/>
      <div class="actions">
        <el-button :loading="cfBusy" @click="onboard(true)">先干跑检查（不改 DNS）</el-button>
        <el-button type="primary" :loading="cfBusy" @click="onboard(false)">正式接入</el-button>
      </div>
      <ul v-if="cfSteps.length" class="steps">
        <li v-for="(st,i) in cfSteps" :key="i" :class="st.ok?'ok':'bad'">{{ st.ok?'✓':'✕' }} {{ st.name }}：{{ st.detail }}</li>
      </ul>
      <p v-if="cfNote" class="hint">{{ cfNote }}</p>
      <p class="hint">注意：收信走 Cloudflare；发信仍走 Resend，新域名要在 Resend 验证并在系统设置填该域名 Resend Token 才能发信。</p>
    </div>
  </div>
</template>
<script setup>
import {onMounted, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import {emailPrefs, emailSavePrefs, emailStats, cfDomainStatus, cfDomainSaveToken, cfDomainClearToken, cfDomainOnboard, cfDomainScan} from '@/request/email.js'
const prefs = reactive({templates:[], blockList:[], allowList:[], autoReply:{enabled:false,subject:'',text:''}})
const stats = ref(null), saving = ref(false)
const tpl = reactive({name:'',subject:'',text:''})
const blockText = ref(''), allowText = ref('')
const cf=reactive({tokenConfigured:false}), cfToken=ref(''), cfDomain=ref(''), cfBusy=ref(false), cfSteps=ref([]), cfNote=ref(''), cfZones=ref([]), cfScanning=ref(false), cfJoining=ref('')
const cfTokenUrl='https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys='+encodeURIComponent(JSON.stringify([{key:'zone',type:'read'},{key:'zone_settings',type:'edit'},{key:'email_routing_rule',type:'edit'},{key:'dns',type:'edit'}]))+'&accountId=*&zoneId=all&name='+encodeURIComponent('马老师邮箱域名接入')
async function loadCf(){try{Object.assign(cf,await cfDomainStatus());if(cf.tokenConfigured)scanCf()}catch{}}
async function scanCf(){if(!cf.tokenConfigured)return;cfScanning.value=true;try{const d=await cfDomainScan();cfZones.value=d.zones||[];if(cfZones.value.length&&!cfDomain.value){const first=cfZones.value.find(z=>!z.joined)||cfZones.value[0];cfDomain.value=first.name}}catch(e){ElMessage.warning('扫描失败：请确认令牌含 Zone Read 权限')}finally{cfScanning.value=false}}
function pickZone(z){cfDomain.value=z.name;ElMessage.success('已选 '+z.name)}
async function saveCfToken(){if(!cfToken.value.trim())return ElMessage.warning('先粘贴令牌');cfBusy.value=true;try{await cfDomainSaveToken(cfToken.value.trim());cfToken.value='';await loadCf();ElMessage.success('令牌已加密保存，正在扫描域名')}finally{cfBusy.value=false}}
async function clearCfToken(){cfBusy.value=true;try{await cfDomainClearToken();cfZones.value=[];await loadCf();ElMessage.success('已删除')}finally{cfBusy.value=false}}
async function onboard(dry){if(!cfDomain.value.trim())return ElMessage.warning('先填新域名');cfBusy.value=true;cfSteps.value=[];cfNote.value='';try{const d=await cfDomainOnboard(cfDomain.value.trim(),dry);cfSteps.value=d.steps||[];cfNote.value=d.note||'';if(d.ok&&!dry)await scanCf();ElMessage[d.ok?'success':'warning'](d.ok?(dry?'干跑通过，未改 DNS':'接入完成'):'有步骤未通过，看下方说明')}catch(e){ElMessage.warning('接入请求失败，请看下方步骤或重试')}finally{cfBusy.value=false}}
async function joinZone(z){if(cfBusy.value)return;cfDomain.value=z.name;cfJoining.value=z.name;try{await onboard(false)}finally{cfJoining.value=''}}
const fmt = b => { b=+b||0; return b>1048576?(b/1048576).toFixed(1)+' MB':b>1024?(b/1024).toFixed(1)+' KB':b+' B' }
async function loadStats(){ try{ stats.value = await emailStats() }catch{} }
onMounted(async () => {
  loadStats(); loadCf()
  try { const d = await emailPrefs(); Object.assign(prefs, d); blockText.value=(d.blockList||[]).join('\n'); allowText.value=(d.allowList||[]).join('\n') } catch {}
})
function addTpl(){ if(!tpl.text && !tpl.subject) return ElMessage.warning('先填模板内容'); prefs.templates.push({...tpl,name:tpl.name||tpl.subject||'模板'}); tpl.name=tpl.subject=tpl.text='' }
async function copyTpl(t){ await navigator.clipboard.writeText((t.subject?t.subject+'\n':'')+t.text); ElMessage.success('已复制') }
async function save(){
  saving.value=true
  try {
    const d = await emailSavePrefs({templates:prefs.templates, blockList:blockText.value.split('\n'), allowList:allowText.value.split('\n'), autoReply:prefs.autoReply})
    Object.assign(prefs,d); ElMessage.success('已保存')
  } finally { saving.value=false }
}
</script>
<style scoped>
.enhance{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-top:16px}
.card{background:var(--el-bg-color,#fff);border:1px solid var(--el-border-color,#e4e7ed);border-radius:10px;padding:16px;min-width:0}
.title{font-weight:600;margin-bottom:12px}
.stats{display:flex;flex-wrap:wrap;gap:8px 16px;margin-bottom:10px;font-size:14px}
.row{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.grow{flex:1;min-width:0}
.actions{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
label{display:block;font-size:13px;margin:8px 0 4px}
.hint{font-size:12px;opacity:.65;word-break:break-all}
button{min-height:44px}.cf-card{grid-column:1/-1}.steps{margin:12px 0 0;padding-left:2px;list-style:none;font-size:14px;line-height:1.7}.steps .ok{color:#185a56}.steps .bad{color:#b42318}.cf-card .el-input{min-height:44px}.zone-list{display:flex;flex-direction:column;gap:8px;margin-bottom:6px}.zone-item{display:flex;align-items:center;gap:10px;text-align:left;width:100%;min-height:56px;padding:6px 8px 6px 14px;border:1px solid var(--el-border-color,#e4e7ed);border-radius:8px;background:var(--el-bg-color,#fff);font-size:15px;color:inherit;box-sizing:border-box}.zone-item.sel{border-color:#185a56;background:#eef6f5}.zone-main{display:flex;align-items:center;gap:10px;flex-wrap:wrap;flex:1;min-width:0;min-height:44px;padding:0;border:0;background:none;cursor:pointer;font-size:15px;color:inherit;text-align:left}.zone-name{font-weight:600;word-break:break-all}.zone-meta{font-size:12px;opacity:.6;word-break:break-all}.zone-tag{font-size:12px;padding:2px 10px;border-radius:999px;white-space:nowrap}.zone-join{min-height:44px;min-width:76px;padding:0 20px;font-size:15px;font-weight:600;flex:none}.zone-tag.on{background:#e6f4ea;color:#137333}.zone-tag.off{background:#fef3e2;color:#b54708}
.cf-token-link{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:8px;background:#185a56;color:#fff;text-decoration:none;font-size:15px;font-weight:600}
@media (max-width:768px){.enhance{grid-template-columns:1fr}.cf-token-link{width:100%;justify-content:center;box-sizing:border-box}.zone-meta{display:none}.zone-tag{display:none}.zone-join{min-width:84px}}
</style>
