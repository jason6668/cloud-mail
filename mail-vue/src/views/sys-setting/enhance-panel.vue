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
  </div>
</template>
<script setup>
import {onMounted, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import {emailPrefs, emailSavePrefs, emailStats} from '@/request/email.js'
const prefs = reactive({templates:[], blockList:[], allowList:[], autoReply:{enabled:false,subject:'',text:''}})
const stats = ref(null), saving = ref(false)
const tpl = reactive({name:'',subject:'',text:''})
const blockText = ref(''), allowText = ref('')
const fmt = b => { b=+b||0; return b>1048576?(b/1048576).toFixed(1)+' MB':b>1024?(b/1024).toFixed(1)+' KB':b+' B' }
async function loadStats(){ try{ stats.value = await emailStats() }catch{} }
onMounted(async () => {
  loadStats()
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
button{min-height:40px}
@media (max-width:768px){.enhance{grid-template-columns:1fr}}
</style>
