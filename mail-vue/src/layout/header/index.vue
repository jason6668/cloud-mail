<template>
  <div class="header" :class="!hasPerm('email:send') ? 'not-send' : ''">
    <div class="header-btn">
      <hanburger @click="changeAside"></hanburger>
      <span class="breadcrumb-item">{{ $t(route.meta.title) }}</span>
    </div>
    <div v-perm="'email:send'" class="writer-box" @click="openSend">
      <div class="writer">
        <Icon icon="material-symbols:edit-outline-sharp" width="20" height="20"/><span class="writer-text">写信</span>
      </div>
    </div>
    <div class="search-box"><el-input v-model="searchQ" placeholder="搜发件人/主题/内容" clearable @keyup.enter="doSearch"><template #append><el-button @click="doSearch">搜索</el-button></template></el-input></div>
    <div class="toolbar">
      <div class="icon-item bell" @click="toggleSound" :title="soundOn?'提醒声音开，点击关':'提醒声音关，点击开'">
        <el-badge :value="unreadCount" :hidden="!unreadCount" :max="99"><Icon :icon="soundOn?'mdi:bell-ring-outline':'mdi:bell-outline'" width="22" height="22"/></el-badge>
      </div>
      <div v-if="uiStore.dark" class="sun-icon icon-item" @click="openDark($event)">
        <Icon icon="mingcute:sun-fill"/>
      </div>
      <div v-else class="dark-icon icon-item" @click="openDark($event)">
        <Icon icon="solar:moon-linear"/>
      </div>
      <div class="notice icon-item" @click="openNotice">
        <Icon icon="streamline-plump:announcement-megaphone"/>
      </div>
      <el-dropdown ref="userinfoRef" @visible-change="e => userInfoShow = e" placement="bottom-end" :teleported="true" popper-class="detail-dropdown">
        <div class="avatar" @click="userInfoHide" >
          <div class="avatar-text">
            <div>{{ formatName(userStore.user.email) }}</div>
          </div>
          <Icon class="setting-icon" icon="mingcute:down-small-fill" width="24" height="24"/>
        </div>
        <template #dropdown>
          <div class="user-details">
            <div class="details-avatar">
              {{ formatName(userStore.user.email) }}
            </div>
            <div class="user-name">
              {{ userStore.user.name }}
            </div>
            <div class="detail-email" @click="copyEmail(userStore.user.email)">
              {{ userStore.user.email }}
            </div>
            <div class="detail-user-type">
              <el-tag>{{ $t(userStore.user.role.name) }}</el-tag>
            </div>
            <div class="action-info">
              <div>
                <span style="margin-right: 10px">{{ $t('sendCount') }}</span>
                <span style="margin-right: 10px">{{ $t('accountCount') }}</span>
              </div>
              <div>
                <div>
                  <span v-if="sendCount" style="margin-right: 5px">{{ sendCount }}</span>
                  <el-tag v-if="!hasPerm('email:send')">{{ sendType }}</el-tag>
                  <el-tag v-else>{{ sendType }}</el-tag>
                </div>
                <div>
                  <el-tag v-if="settingStore.settings.manyEmail || settingStore.settings.addEmail">
                    {{ $t('disabled') }}
                  </el-tag>
                  <span v-else-if="accountCount && hasPerm('account:add')"
                        style="margin-right: 5px">{{ $t('totalUserAccount', {msg: accountCount}) }}</span>
                  <el-tag v-else-if="!accountCount && hasPerm('account:add')">{{ $t('unlimited') }}</el-tag>
                  <el-tag v-else-if="!hasPerm('account:add')">{{ $t('unauthorized') }}</el-tag>
                </div>
              </div>
            </div>
            <div class="logout">
              <el-button type="primary" :loading="logoutLoading" @click="clickLogout">{{ $t('logOut') }}</el-button>
            </div>
          </div>
        </template>
      </el-dropdown>
    </div>
  </div>
  <el-dialog v-model="searchShow" title="搜索结果" append-to-body align-center width="620px" class="add-account-dialog">
    <div class="search-list">
      <div v-for="r in searchResults" :key="r.emailId" class="search-row" @click="openResult(r)">
        <div class="search-subj">{{r.subject||'(无主题)'}}</div>
        <div class="search-meta">{{r.name||r.sendEmail}} · 收件 {{r.accountEmail||r.toEmail}} · {{r.createTime}}</div>
        <div class="search-snip">{{(r.text||'').slice(0,90)}}</div>
      </div>
      <el-empty v-if="!searchResults.length" description="没搜到" :image-size="60"/>
    </div>
  </el-dialog>
</template>

<script setup>
import router from "@/router";
import hanburger from '@/components/hamburger/index.vue'
import {logout} from "@/request/login.js";
import {Icon} from "@iconify/vue";
import {useUiStore} from "@/store/ui.js";
import {useUserStore} from "@/store/user.js";
import {useRoute} from "vue-router";
import {computed, ref, onMounted, onUnmounted} from "vue";
import {emailSearch,emailNotifyState} from "@/request/email.js";
import {useEmailStore} from "@/store/email.js";
import {useSettingStore} from "@/store/setting.js";
import {hasPerm} from "@/perm/perm.js"
import {useI18n} from "vue-i18n";
import {setExtend} from "@/utils/day.js"

const {t} = useI18n();
const route = useRoute();
const settingStore = useSettingStore();
const userStore = useUserStore();
const uiStore = useUiStore();
const logoutLoading = ref(false)
const emailStore=useEmailStore(); const searchQ=ref(''); const searchShow=ref(false); const searchResults=ref([])
async function doSearch(){ if(!searchQ.value.trim())return; searchResults.value=await emailSearch(searchQ.value.trim()); searchShow.value=true }
function openResult(r){ emailStore.contentData.email=r; emailStore.contentData.showStar=false; emailStore.contentData.showReply=false; emailStore.contentData.showUnread=true; searchShow.value=false; router.push({name:'content'}) }
const unreadCount=ref(0); const soundOn=ref(localStorage.getItem('mail-sound')==='1'); let lastLatest=0; let pollTimer=null
function toggleSound(){ soundOn.value=!soundOn.value; localStorage.setItem('mail-sound',soundOn.value?'1':'0'); ElMessage({message:soundOn.value?'新邮件提醒声音已开':'声音已关，仍有角标提示',type:'success',plain:true}) }
function beep(){ try{ const ctx=new (window.AudioContext||window.webkitAudioContext)(); const o=ctx.createOscillator(); o.frequency.value=880; o.connect(ctx.destination); o.start(); o.stop(ctx.currentTime+0.18) }catch(e){} }
async function poll(){ try{ const st=await emailNotifyState(); unreadCount.value=st.unread||0; if(lastLatest && st.latestId>lastLatest){ ElMessage({message:'有新邮件到了',type:'success',plain:true}); if(soundOn.value) beep(); emailStore.emailScroll?.refreshList?.() } lastLatest=Math.max(lastLatest,st.latestId||0) }catch(e){} }
onMounted(()=>{ poll(); pollTimer=setInterval(poll,30000) }); onUnmounted(()=>clearInterval(pollTimer))
const userInfoShow = ref(false)
const userinfoRef = ref({})

const accountCount = computed(() => {
  return userStore.user.role.accountCount
})

const sendType = computed(() => {

  if (settingStore.settings.send === 1) {
    return t('disabled')
  }

  if (!hasPerm('email:send')) {
    return t('unauthorized')
  }

  if (userStore.user.role.sendType === 'ban') {
    return t('sendBanned')
  }

  if (!userStore.user.role.sendCount) {
    return t('unlimited')
  }

  if (userStore.user.role.sendType === 'day') {
    return t('daily')
  }

  if (userStore.user.role.sendType === 'count') {
    return t('total')
  }
})

const sendCount = computed(() => {


  if (!hasPerm('email:send')) {
    return null
  }

  if (userStore.user.role.sendType === 'ban') {
    return null
  }

  if (!userStore.user.role.sendCount) {
    return null
  }

  if (settingStore.settings.send === 1) {
    return null
  }

  return userStore.user.sendCount + '/' + userStore.user.role.sendCount
})

function userInfoHide(e) {
    if (userInfoShow.value) {
        userinfoRef.value.handleClose()
    } else {
        userinfoRef.value.handleOpen()
    }
}

async function copyEmail(email) {
  try {
    await navigator.clipboard.writeText(email);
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

function changeLang(lang) {
  setExtend(lang === 'en' ? 'en' : 'zh-cn')
  settingStore.lang = lang
}

function openNotice() {
  localStorage.removeItem('mail-notice-dismissed')
  uiStore.showNotice()
}

function openDark(e) {

  const nextIsDark = !uiStore.dark
  const root = document.documentElement

  if (!document.startViewTransition) {
    switchDark(nextIsDark, root);
    return
  }

  const x = e.clientX
  const y = e.clientY

  const maxX = Math.max(x, window.innerWidth - x)
  const maxY = Math.max(y, window.innerHeight - y)
  const endRadius = Math.hypot(maxX, maxY)

  // 标记切换目标，供 CSS 选择器使用
  root.setAttribute('data-theme-to', nextIsDark ? 'dark' : 'light')
  root.style.setProperty('--vt-x', `${x}px`)
  root.style.setProperty('--vt-y', `${y}px`)
  root.style.setProperty('--vt-end-radius', `${endRadius + 10}px`)

  const transition = document.startViewTransition(() => {
    switchDark(nextIsDark, root);
  })

  transition.finished.finally(() => {
    // 清理标记
    root.removeAttribute('data-theme-to')
  })
}

function switchDark(nextIsDark, root) {
  root.setAttribute('class', nextIsDark ? 'dark' : '')
  const metaTag = document.getElementById('theme-color-meta');
  const isMobile =  !window.matchMedia("(pointer: fine) and (hover: hover)").matches;
  metaTag.setAttribute('content', nextIsDark ? (isMobile ? '#141414' : '#000000') : (isMobile ? '#FFFFFF' : '#F1F1F1'));
  uiStore.dark = nextIsDark
}

function openSend() {
  uiStore.writerRef.open()
}

function changeAside() {
  uiStore.asideShow = !uiStore.asideShow
}

function clickLogout() {
  logoutLoading.value = true
  logout().then(() => {
    localStorage.removeItem("token")
    router.replace('/login')
  }).finally(() => {
    logoutLoading.value = false
  })
}

function formatName(email) {
  return email[0]?.toUpperCase() || ''
}

</script>
<style>
.detail-dropdown {
  color: var(--el-text-color-primary) !important;
}
.search-box{flex:0 1 420px;min-width:0;margin-left:auto}
.detail-dropdown{z-index:3000!important}
.detail-dropdown .el-dropdown-menu{padding:0}
@media (max-width:767px){.search-box{flex:1 1 auto}}.search-list{max-height:60vh;overflow:auto}.search-row{padding:12px 6px;border-bottom:1px solid #e3ebe8;cursor:pointer;min-height:44px}.search-row:hover{background:#f4f8f6}.search-subj{font-weight:700;color:#12312c}.search-meta{font-size:12px;color:#5f716c;margin:3px 0}.search-snip{font-size:13px;color:#44554f}.bell{display:flex;align-items:center;min-width:40px;min-height:40px;justify-content:center;cursor:pointer}
@media (max-width:1100px){.toolbar .notice{display:none}}
@media (max-width:900px){.breadcrumb-item{display:none}.writer-text{display:none}.header .writer{padding:0 14px}}
@media (max-width:767px){.search-box{max-width:none;margin:0 2px}.search-box .el-input__inner{font-size:14px}.toolbar .dark-icon,.toolbar .sun-icon{display:none}.header{gap:6px;padding-right:8px}}
</style>
<style lang="scss" scoped>

:deep(.el-popper.is-pure) {
  border-radius: 6px;
}

.user-details {
  width: min(280px, calc(100vw - 24px));
  box-sizing: border-box;
  padding: 4px 16px 0;
  font-size: 14px;
  display: grid;
  grid-template-columns: 1fr;
  justify-items: center;

  .user-name {
    font-weight: bold;
    margin-top: 10px;
    padding-left: 20px;
    padding-right: 20px;
    width: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    text-align: center;
  }

  .detail-user-type {
    margin-top: 10px;
  }

  .action-info {
    width: 100%;
    display: grid;
    grid-template-columns: auto auto;
    margin-top: 10px;

    > div:first-child {
      display: grid;
      align-items: center;
      gap: 10px;
    }

    > div:last-child {
      display: grid;
      gap: 10px;
      text-align: center;

      > div {
        display: flex;
        align-items: center;
      }
    }
  }

  .detail-email {
    padding-left: 20px;
    padding-right: 20px;
    width: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    text-align: center;
    color: var(--regular-text-color);
    cursor: pointer;
  }

  .logout {
    margin-top: 20px;
    width: 100%;
    padding-left: 10px;
    padding-right: 10px;
    padding-bottom: 10px;

    .el-button {
      border-radius: 6px;
      height: 28px;
      width: 100%;
    }
  }

  .details-avatar {
    margin-top: 20px;
    height: 40px;
    width: 40px;
    background: var(--el-bg-color);
    color: var(--el-text-color-primary);
    border: 1px solid var(--dark-border);
    font-size: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
  }
}


.header {
  font-size: 12px;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  height: 100%;
  gap: 10px;
  padding: 0 12px 0 4px;
  box-sizing: border-box;
  min-width: 0;
}

.writer-box {
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;

  .writer {
    height: 40px; padding: 0 20px; gap:6px;
    border-radius: 999px;
    color: #ffffff; font-weight:700; font-size:15px;
    box-shadow:0 10px 22px -10px rgba(15,118,110,.6);
    background:#185a56;
    transition: all 0.3s ease;
    display: flex;
    align-items: center;
    justify-content: center;

    .writer-text {
      margin-left: 2px;
      font-size: 14px;
      font-weight: bold;;
    }
  }
}

.header-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  height: 100%;
  min-width: 0;
}

.breadcrumb-item {
  font-weight: bold;
  font-size: 19px; letter-spacing:.5px;
  color: #12312c; margin-left:6px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.toolbar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  flex: 0 0 auto;
  gap: 8px;
  @media (max-width: 767px) {
    gap: 6px;
  }

  .icon-item {
    align-self: center;
    width: 30px;
    height: 30px;
    border-radius: 12px; width:38px; height:38px; background:rgba(255,255,255,.7);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }

  .icon-item:hover {
    background:#dff2ec;
  }

  .notice { font-size: 22px; }

  .dark-icon {
    font-size: 20px;
  }

  .sun-icon {
    font-size: 24px;
  }

  .avatar {
    display: flex;
    align-items: center;
    cursor: pointer;

    .avatar-text {
      background:#185a56;
      color: #fff; font-weight:700;
      height: 38px;
      width: 38px;
      display: flex;
      justify-content: center;
      align-items: center;
      border-radius: 50%; border:none;
    }

    .setting-icon {
      position: relative;
      top: 0;
      margin: 0 -4px 0 0;
    }
  }

}

.el-tooltip__trigger:first-child:focus-visible {
  outline: unset;
}
</style>
