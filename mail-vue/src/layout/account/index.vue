<template>
  <div class="account-box">
    <div class="head-opt">
      <Icon v-perm="'account:add'" class="icon add" icon="ion:add-outline" width="23" height="23" @click="add"/>
      <Icon class="icon refresh" icon="ion:reload" width="18" height="18" @click="refresh"/>
      <el-button size="small" class="tool-btn" @click="exportAccounts('txt')">导出</el-button>
      <el-button size="small" class="tool-btn" @click="openCleanup">清理</el-button>
    </div>
    <div class="group-filter"><el-select v-model="groupFilter" clearable placeholder="全部分组" size="small" style="width:100%"><el-option v-for="g in groups" :key="g" :label="g" :value="g"/></el-select></div>
    <el-scrollbar class="scrollbar" ref="scrollbarRef">
      <div v-infinite-scroll="getAccountList" :infinite-scroll-distance="600" :infinite-scroll-immediate="false">
        <el-card class="item" :class="itemBg(item.accountId)" v-for="item in filteredAccounts" :key="item.accountId"
                 @click="changeAccount(item)">
          <div class="account-row">
            <div class="avatar">{{ (item.email || '?').charAt(0).toUpperCase() }}</div>
            <div class="account">{{ item.email }}<div v-if="item.remark||item.groupName" class="remark-line">{{ [item.groupName,item.remark].filter(Boolean).join(' · ') }}</div></div>
          </div>
          <div class="opt">
            <div class="send-email" @click.stop>
              <Icon @click="setAllReceive(item)" v-if="!item.allReceive" icon="eva:email-fill" width="22" height="22" color="#fccb1a"/>
              <Icon @click="setAllReceive(item)" v-else icon="flat-color-icons:folder" width="22" height="22" color="#23c4f1" />
            </div>
            <div class="settings" @click.stop>
              <Icon icon="fluent-color:clipboard-24" width="22" height="22" @click.stop="copyAccount(item.email)"/>
              <Icon icon="fluent:settings-24-filled" width="21" height="21" color="#909399"
                    v-if="showNullSetting(item)"/>
              <el-dropdown v-else>
                <Icon icon="fluent:settings-24-filled" width="21" height="21" color="#909399"/>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item v-if="hasPerm('email:send')" @click="openSetName(item)">{{ $t('rename') }}
                    </el-dropdown-item>
                    <el-dropdown-item v-if="item.accountId !== userStore.user.accountId && hasPerm('account:delete')"
                                      @click="remove(item)">{{ $t('delete') }}
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>
        </el-card>

        <!-- Initial Loading Skeleton -->
        <template v-if="loading">
          <el-skeleton v-for="i in skeletonRows" :key="i" animated>
            <template #template>
              <el-card class="item">
                <el-skeleton-item variant="p" style="width: 70%; height: 20px; margin-bottom: 25px"/>
                <div style="display: flex; justify-content: space-between">
                  <el-skeleton-item variant="text" style="width: 20px"/>
                  <el-skeleton-item variant="text" style="width: 20px"/>
                </div>
              </el-card>
            </template>
          </el-skeleton>
        </template>

        <!-- Follow Loading Skeleton -->
        <template v-if="accounts.length > 0 && !noLoading">
          <el-skeleton animated>
            <template #template>
              <el-card class="item">
                <el-skeleton-item variant="p" style="width: 70%; height: 20px; margin-bottom: 20px"/>
                <div style="display: flex; justify-content: space-between">
                  <el-skeleton-item variant="text" style="width: 20px"/>
                  <el-skeleton-item variant="text" style="width: 20px"/>
                </div>
              </el-card>
            </template>
          </el-skeleton>
        </template>

        <div class="noLoading" v-if="noLoading && accounts.length > 0">
          <div>{{ $t('noMoreData') }}</div>
        </div>
        <div class="empty" v-if="noLoading && accounts.length === 0">
          <el-empty :description="$t('noMessagesFound')"/>
        </div>
      </div>

    </el-scrollbar>
    <el-dialog v-model="showAdd" :title="$t('addAccount')" append-to-body align-center width="520px" class="add-account-dialog" :close-on-click-modal="true">
      <div class="container">
        <el-input v-model="addForm.email" ref="addRef" type="text" :placeholder="$t('emailAccount')" autocomplete="off">
          <template #append>
            <div @click.stop="openSelect">
              <el-select
                  ref="mySelect"
                  v-model="addForm.suffix"
                  :placeholder="$t('select')"
                  class="select"
              >
                <el-option
                    v-for="item in domainList"
                    :key="item"
                    :label="item"
                    :value="item"
                />
              </el-select>
              <div>
                <span>{{ addForm.suffix }}</span>
                <Icon class="setting-icon" icon="mingcute:down-small-fill" width="20" height="20"/>
              </div>
            </div>
          </template>
        </el-input>
        <el-button class="btn" type="primary" @click="submit" :loading="addLoading"
        >{{ $t('add') }}
        </el-button>
      </div>
      <el-divider>管理员批量生成</el-divider>
      <div class="batch-box">
        <label class="field-label">邮箱前缀</label>
        <el-input v-model="batchForm.prefix" type="text" placeholder="如 test-batch，生成 test-batch-01、-02…" autocomplete="off"/>
        <div class="batch-row">
          <div class="batch-col">
            <label class="field-label">数量</label>
            <el-input-number v-model="batchForm.count" :min="1" :max="100" controls-position="right" style="width:100%"/>
          </div>
          <div class="batch-col grow">
            <label class="field-label">域名</label>
            <el-select v-model="batchForm.suffix" style="width:100%">
              <el-option v-for="item in domainList" :key="item" :label="item" :value="item"/>
            </el-select>
          </div>
        </div>
        <el-button class="btn batch-btn" type="primary" @click="submitBatch" :loading="batchLoading">批量生成</el-button>
        <p class="batch-tip">重名自动跳过、编号顺延，生成后可一键复制全部。</p>
      </div>
      <div v-if="batchResult.length" style="margin-top:12px">
        <el-input type="textarea" :rows="Math.min(batchResult.length,8)" readonly :model-value="batchResult.join('\n')"/>
        <el-button style="margin-top:8px" @click="copyBatch">复制全部邮箱</el-button>
        <el-button style="margin-top:8px" @click="downloadList(batchResult,'txt')">导出txt</el-button>
        <el-button style="margin-top:8px" @click="downloadList(batchResult,'csv')">导出csv</el-button>
        <span v-if="batchSkipped.length" style="margin-left:8px;font-size:12px;color:#909399">跳过已存在 {{ batchSkipped.length }} 个，编号自动顺延</span>
      </div>
      <div
          class="add-email-turnstile"
          :class="verifyShow ? 'turnstile-show' : 'turnstile-hide'"
          :data-sitekey="settingStore.settings.siteKey"
          data-callback="onTurnstileSuccess"
          data-error-callback="onTurnstileError"
      >
        <span style="font-size: 12px;color: #F56C6C" v-if="botJsError">{{ $t('verifyModuleFailed') }}</span>
      </div>
    </el-dialog>
    <el-dialog v-model="remarkShow" title="备注/分组" append-to-body align-center width="420px" class="add-account-dialog">
      <label class="field-label">分组（如 注册用）</label><el-input v-model="remarkForm.groupName" maxlength="30"/>
      <label class="field-label" style="margin-top:12px">备注</label><el-input v-model="remarkForm.remark" maxlength="60"/>
      <el-button class="btn" type="primary" @click="saveRemark">保存</el-button>
    </el-dialog>
    <el-dialog v-model="cleanupShow" title="清理没用邮箱" append-to-body align-center width="560px" class="add-account-dialog">
      <div class="cleanup-head"><span>多久没收信算没用</span><el-input-number v-model="cleanupDays" :min="1" :max="3650" controls-position="right"/><span>天</span><el-button @click="loadInactive" :loading="cleanupLoading">查找</el-button></div>
      <p class="batch-tip">只列出来给你勾选，绝不自动删；主邮箱不在名单里。</p>
      <div class="cleanup-list"><label v-for="r in inactiveList" :key="r.accountId" class="cleanup-row"><el-checkbox v-model="r.checked"/><span class="cleanup-email">{{r.email}}</span><span class="cleanup-meta">{{r.mailCount?('上次 '+r.lastTime):'从未收信'}}</span></label>
      <el-empty v-if="!inactiveList.length" description="没有符合的邮箱" :image-size="60"/></div>
      <el-button class="btn" type="danger" :disabled="!inactiveList.some(r=>r.checked)" @click="doCleanup">删除勾选的 {{inactiveList.filter(r=>r.checked).length}} 个</el-button>
    </el-dialog>
    <el-dialog v-model="setNameShow" :title="$t('changeUserName')" append-to-body align-center width="420px" class="add-account-dialog">
      <div class="container">
        <el-input v-model="accountName" type="text" :placeholder="$t('username')" autocomplete="off">
        </el-input>
        <el-button class="btn" type="primary" @click="setName" :loading="setNameLoading"
        >{{ $t('save') }}
        </el-button>
      </div>
    </el-dialog>
  </div>
</template>
<script setup>
import {Icon} from "@iconify/vue";
import {nextTick, reactive, ref, watch, computed} from "vue";
import {accountList, accountAdd, accountDelete, accountSetName, accountSetAllReceive, accountBatchAdd, accountSetRemark, accountExportData, accountInactive, accountBatchDelete} from "@/request/account.js";
import {sleep} from "@/utils/time-utils.js"
import {isEmail} from "@/utils/verify-utils.js";
import {useSettingStore} from "@/store/setting.js";
import {useAccountStore} from "@/store/account.js";
import {useEmailStore} from "@/store/email.js";
import {useUserStore} from "@/store/user.js";
import {hasPerm} from "@/perm/perm.js"
import {useI18n} from "vue-i18n";
import {AccountAllReceiveEnum} from "@/enums/account-enum.js";
import {download} from "@/utils/code-utils.js";

const {t} = useI18n();
const userStore = useUserStore();
const accountStore = useAccountStore();
const settingStore = useSettingStore();
const emailStore = useEmailStore();
const showAdd = ref(false)
const addLoading = ref(false);
const domainList = settingStore.domainList
const accounts = reactive([])
const noLoading = ref(false)
const loading = ref(false)
const followLoading = ref(false);
const verifyShow = ref(false)
const setNameShow = ref(false)
const setNameLoading = ref(false)
const accountName = ref(null)
const addRef = ref({})
const scrollbarRef = ref({})
let account = null
let turnstileId = null
const botJsError = ref(false)
let verifyToken = ''
let verifyErrorCount = 0
let first = true
const addForm = reactive({
  email: '',
  suffix: settingStore.domainList[0]
})
const batchForm = reactive({ prefix: '', count: 10, suffix: settingStore.domainList[0] })
const batchLoading = ref(false)
const batchResult = ref([])
const batchSkipped = ref([])
async function submitBatch() {
  if (!batchForm.prefix.trim()) return
  batchLoading.value = true
  try {
    const res = await accountBatchAdd(batchForm.prefix.trim(), batchForm.count, batchForm.suffix.replace('@',''))
    batchResult.value = res.created || []
    batchSkipped.value = res.skipped || []
    getAccountList(true)
  } finally { batchLoading.value = false }
}
async function copyBatch() { await navigator.clipboard.writeText(batchResult.value.join('\n')); ElMessage({message:'已复制',type:'success',plain:true}) }
const groupFilter=ref(''); const groups=computed(()=>[...new Set(accounts.map(a=>a.groupName).filter(Boolean))])
const filteredAccounts=computed(()=>groupFilter.value?accounts.filter(a=>a.groupName===groupFilter.value):accounts)
function downloadList(list,fmt){ if(fmt==='csv') download('mailboxes.csv','email\n'+list.join('\n'),'text/csv'); else download('mailboxes.txt',list.join('\n')) }
async function exportAccounts(fmt){ const list=await accountExportData(); if(fmt==='csv') download('mailboxes.csv','email,group,remark\n'+list.map(a=>[a.email,a.groupName||'',a.remark||''].join(',')).join('\n'),'text/csv'); else download('mailboxes.txt',list.map(a=>a.email).join('\n')); ElMessage({message:'已导出 '+list.length+' 个邮箱',type:'success',plain:true}) }
const remarkShow=ref(false); const remarkForm=reactive({accountId:0,remark:'',groupName:''})
function openRemark(item){ Object.assign(remarkForm,{accountId:item.accountId,remark:item.remark||'',groupName:item.groupName||''}); remarkShow.value=true }
async function saveRemark(){ await accountSetRemark(remarkForm.accountId,remarkForm.remark,remarkForm.groupName); const a=accounts.find(x=>x.accountId===remarkForm.accountId); if(a){a.remark=remarkForm.remark;a.groupName=remarkForm.groupName} remarkShow.value=false; ElMessage({message:'已保存',type:'success',plain:true}) }
const cleanupShow=ref(false); const cleanupDays=ref(90); const cleanupLoading=ref(false); const inactiveList=ref([])
async function loadInactive(){ cleanupLoading.value=true; try{ inactiveList.value=(await accountInactive(cleanupDays.value)).map(r=>({...r,checked:false})) } finally{cleanupLoading.value=false} }
function openCleanup(){ cleanupShow.value=true; loadInactive() }
function doCleanup(){ const sel=inactiveList.value.filter(r=>r.checked); ElMessageBox.confirm('确定删除这 '+sel.length+' 个邮箱？删后收不到信，谨慎。','二次确认',{confirmButtonText:'确定删除',cancelButtonText:'取消',type:'warning'}).then(async()=>{ const r=await accountBatchDelete(sel.map(x=>x.accountId)); ElMessage({message:'已删除 '+(r.deleted??sel.length)+' 个',type:'success',plain:true}); cleanupShow.value=false; refresh() }) }
let skeletonRows = 10
const queryParams = {
  accountId: 0,
  size: 20
}

const mySelect = ref()

if (hasPerm('account:query')) {
  getAccountList()
}

watch(() => accountStore.changeUserAccountName, () => {
  accounts[0].name = accountStore.changeUserAccountName
})


const openSelect = () => {
  mySelect.value.toggleMenu()
}

window.onTurnstileError = (e) => {
  if (verifyErrorCount >= 4) {
    return
  }
  verifyErrorCount++
  console.warn('人机验加载失败', e)
  setTimeout(() => {
    nextTick(() => {
      if (!turnstileId) {
        turnstileId = window.turnstile.render('.add-email-turnstile')
      } else {
        window.turnstile.reset(turnstileId);
      }
    })
  }, 1500)
};

window.onTurnstileSuccess = (token) => {
  verifyToken = token;
};

function getSkeletonRows() {
  if (accounts.length > 20) return skeletonRows = 20
  if (accounts.length === 0) return skeletonRows = 1
  skeletonRows = accounts.length
}

function setName() {

  let name = accountName.value

  if (name === account.name) {
    setNameShow.value = false
    return
  }

  if (!name) {
    ElMessage({
      message: t('emptyUserNameMsg'),
      type: 'error',
      plain: true,
    })
    return;
  }

  setNameLoading.value = true
  accountSetName(account.accountId, name).then(() => {
    account.name = name
    setNameShow.value = false

    if (account.accountId === userStore.user.accountId) {
      userStore.user.name = name
    }

    ElMessage({
      message: t('saveSuccessMsg'),
      type: "success",
      plain: true
    })
  }).finally(() => {
    setNameLoading.value = false
  })
}

function openSetName(accountItem) {
  accountName.value = accountItem.name
  account = accountItem
  setNameShow.value = true
}

function setAllReceive(account) {
  let allReceiveAccount = accounts.find(account => account.allReceive === AccountAllReceiveEnum.ENABLED);
  if (allReceiveAccount && allReceiveAccount.accountId !== account.accountId) allReceiveAccount.allReceive = AccountAllReceiveEnum.DISABLED;
  account.allReceive = account.allReceive === AccountAllReceiveEnum.DISABLED ? AccountAllReceiveEnum.ENABLED : AccountAllReceiveEnum.DISABLED;
  accountSetAllReceive(account.accountId).catch(() => {
    account.allReceive = account.allReceive === AccountAllReceiveEnum.DISABLED ? AccountAllReceiveEnum.ENABLED : AccountAllReceiveEnum.DISABLED;
    if (allReceiveAccount) allReceiveAccount.allReceive = AccountAllReceiveEnum.ENABLED;
  }).then(() => {
    if (account.allReceive === AccountAllReceiveEnum.ENABLED) {
      ElMessage({
        message: t('setSuccess'),
        type: 'success',
        plain: true,
      })
    }
    changeAccount(account);
    emailStore.emailScroll?.refreshList();
    emailStore.sendScroll?.refreshList();
  })
}


function showNullSetting(item) {
  return !hasPerm('email:send') && !(item.accountId !== userStore.user.accountId && hasPerm('account:delete'))
}

function itemBg(accountId) {
  return accountStore.currentAccountId === accountId ? 'item-choose' : ''
}

function remove(account) {
  ElMessageBox.confirm(t('delConfirm', {msg: account.email}), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning'
  }).then(() => {
    accountDelete(account.accountId).then(() => {
      const index = accounts.findIndex(item => item.accountId === account.accountId);
      accounts.splice(index, 1);
      if (accounts.length < queryParams.size) {
        getAccountList()
      }
      ElMessage({
        message: t('delSuccessMsg'),
        type: 'success',
        plain: true,
      })
    })
  });
}

function refresh() {
  if (loading.value) {
    return
  }
  loading.value = false
  followLoading.value = false
  noLoading.value = false
  queryParams.accountId = 0
  getSkeletonRows();
  scrollbarRef.value.setScrollTop(0)
  accounts.splice(0, accounts.length)
  getAccountList()
}

function changeAccount(account) {
  accountStore.currentAccountId = account.accountId
  accountStore.currentAccount = account
}

function add() {
  showAdd.value = true
  setTimeout(() => {
    addRef.value.focus()
  }, 100)
}

async function copyAccount(account) {
  try {
    await navigator.clipboard.writeText(account);
    ElMessage({
      message: t('copySuccessMsg'),
      type: 'success',
      plain: true,
    })
  } catch (err) {
    console.error(`${t('copyFailMsg')}:`, err);
    ElMessage({
      message: t('copyFailMsg'),
      type: 'error',
      plain: true,
    })
  }
}

function getAccountList() {

  if (loading.value || followLoading.value || noLoading.value) return;

  if (accounts.length === 0) {
    loading.value = true
  } else {
    followLoading.value = true
  }

  let start = Date.now();

  accountList(queryParams.accountId, queryParams.size).then(async list => {

    let end = Date.now();
    let duration = end - start;
    if (duration < 300) {
      await sleep(300 - duration)
    }

    if (list.length < queryParams.size) {
      noLoading.value = true
    }
    if (accounts.length === 0) {
      accountStore.currentAccount = list[0]
    }
    queryParams.accountId = list.at(-1).accountId
    accounts.push(...list)

    loading.value = false
    followLoading.value = false
    first = false
  }).catch(() => {
    loading.value = false
    followLoading.value = false
  })
}


function submit() {

  if (!addForm.email) {
    ElMessage({
      message: t('emptyEmailMsg'),
      type: "error",
      plain: true
    })
    return
  }

  if (addForm.email.length < settingStore.settings.minEmailPrefix) {
    ElMessage({
      message: t('minEmailPrefix', {msg: settingStore.settings.minEmailPrefix}),
      type: 'error',
      plain: true,
    })
    return
  }

  if (!isEmail(addForm.email + addForm.suffix)) {
    ElMessage({
      message: t('notEmailMsg'),
      type: "error",
      plain: true
    })
    return
  }

  if (!verifyToken && (settingStore.settings.addEmailVerify === 0 || (settingStore.settings.addEmailVerify === 2 && settingStore.settings.addVerifyOpen))) {
    if (!verifyShow.value) {
      verifyShow.value = true
      nextTick(() => {
        if (!turnstileId) {
          try {
            turnstileId = window.turnstile.render('.add-email-turnstile')
          } catch (e) {
            botJsError.value = true
            console.log('人机验证js加载失败')
          }
        } else {
          window.turnstile.reset('.add-email-turnstile')
        }
      })
    } else if (!botJsError.value) {
      ElMessage({
        message: t('botVerifyMsg'),
        type: "error",
        plain: true
      })
    }
    return;
  }

  addLoading.value = true
  accountAdd(addForm.email + addForm.suffix, verifyToken).then(account => {
    addLoading.value = false
    showAdd.value = false
    addForm.email = ''
    accounts.push(account)
    verifyToken = ''
    settingStore.settings.addVerifyOpen = account.addVerifyOpen
    ElMessage({
      message: t('addSuccessMsg'),
      type: "success",
      plain: true
    })
    verifyShow.value = false
    userStore.refreshUserInfo()
  }).catch(res => {
    if (res.code === 400) {
      verifyToken = ''
      if (turnstileId) {
        window.turnstile.reset(turnstileId)
      } else {
        nextTick(() => {
          turnstileId = window.turnstile.render('.add-email-turnstile')
        })
      }
      verifyShow.value = true
    }
    addLoading.value = false
  })
}
</script>
<style>
path[fill="#ffdda1"] {
  fill: #ffdd7d;
}
</style>
<style scoped lang="scss">
.account-box {

  border-right: 1px solid var(--el-border-color) !important;
  background: rgba(255,255,255,.72);
  height: 100%;
  overflow: hidden;

  .head-opt {
    display: flex;
    align-items: center; gap:8px;
    height: 52px; padding:0 12px; flex-wrap:nowrap; box-sizing:border-box;
    box-shadow: var(--header-actions-border);
    padding-left: 10px;
    padding-right: 10px;

    .icon {
      cursor: pointer; width:34px; height:34px; padding:7px; border-radius:10px;
      background:#fff; color:#0f766e; box-shadow:0 4px 12px -6px rgba(18,49,44,.3);
    }
    .icon:active{transform:scale(.94)}

    .refresh {
      margin-left: 10px;
    }

    .add {
      margin-left: 2px;
    }

    .head-opt:not(.add) .refresh {
      margin-left: 5px;
    }
  }

  .tool-btn{min-height:36px;flex:0 0 auto;margin-left:0}.group-filter{padding:8px 12px 0}.remark-line{font-size:12px;color:#5f716c;font-weight:400;margin-top:2px;white-space:normal}
.cleanup-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cleanup-list{max-height:46vh;overflow:auto;margin:10px 0}.cleanup-row{display:flex;align-items:center;gap:8px;padding:10px 4px;border-bottom:1px solid #e3ebe8;min-height:44px;cursor:pointer}.cleanup-email{flex:1;word-break:break-all}.cleanup-meta{font-size:12px;color:#5f716c;white-space:nowrap}
@media (max-width:767px){.tool-btn{min-height:40px}.head-opt{flex-wrap:wrap;height:auto;padding:8px}}
.scrollbar {
    width: 100%;
    height: calc(100% - 96px);
    overflow: auto;
    @media (max-width: 767px) {
      height: calc(100% - 96px);
    }

    .empty {
      display: flex;
      justify-content: center;
      align-items: center;
      height: 100%;
    }

    .noLoading {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 10px 0;
      color: var(--secondary-text-color);
    }
  }

  .btn {
    width: 100%;
    margin-top: 15px;
  }

  .item {
    background: #ffffff;
    border: 1px solid rgba(15,118,110,.10);
    border-radius: 8px;
    padding: 12px;
    margin-bottom: 10px;
    margin-left: 12px;
    margin-right: 12px;
    cursor: pointer;
    
    transition: transform .12s, box-shadow .12s;
    &:hover{background:#f4f8f6}
    .account-row{display:flex;align-items:center;gap:10px;margin-bottom:12px;min-width:0}
    .avatar{flex:0 0 38px;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;
      background:#185a56;color:#fff;font-weight:800;font-size:16px}
    .account {
      font-weight: 700; font-size:14px; color:#12312c; min-width:0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .opt {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: #888;

      .settings {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .send-email {
        display: flex;
        align-items: center;
      }
    }

    :deep(.el-card__body) {
      padding: 0;
    }
  }

  .item:first-child {
    margin-top: 10px;
  }

  .item-choose {
    background:#e7f0ed;
    border-color:#185a56;
  }
}


.setting-icon {
  position: relative;
  top: 6px;
}

:deep(.el-input-group__append) {
  padding: 0 !important;
  padding-left: 8px !important;
  background: var(--el-bg-color);
}


.select {
  position: absolute;
  right: 30px;
  width: 100px;
  opacity: 0;
  pointer-events: none;
}

:deep(.el-pagination .el-select) {
  width: 100px;
  background: var(--el-bg-color);
}

.add-email-turnstile {
  margin-top: 15px;
}

.turnstile-show {
  opacity: 1;
}

.turnstile-hide {
  opacity: 0;
  pointer-events: none;
  position: fixed;
}

</style>
