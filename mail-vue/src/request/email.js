import http from '@/axios/index.js';

export function emailList(accountId, allReceive, emailId, timeSort, size, type) {
    return http.get('/email/list', {params: {accountId, allReceive, emailId, timeSort, size, type}})
}

export function emailDelete(emailIds) {
    return http.delete('/email/delete?emailIds=' + emailIds)
}

export function emailLatest(emailId, accountId, allReceive) {
    return http.get('/email/latest', {params: {emailId, accountId, allReceive}, noMsg: true })
}

export function emailRead(emailIds) {
    return http.put('/email/read', {emailIds}, {noMsg: true})
}

export function emailSend(form,progress) {
    return http.post('/email/send', form,{
        onUploadProgress: (e) => {
            progress(e)
        },
        noMsg: true
    })
}export function emailSearch(q){return http.get('/email/search',{params:{q}})}
export function emailNotifyState(){return http.get('/email/notifyState',{noMsg:true})}
export function emailPrefs(){return http.get('/email/prefs')}
export function emailSavePrefs(d){return http.put('/email/prefs',d)}
export function emailStats(){return http.get('/email/stats')}
export function emailBatchReadState(emailIds,unread){return http.put('/email/batchReadState',{emailIds,unread})}
export function emailExportEml(emailId){return http.get('/email/exportEml',{params:{emailId}})}

export function cfDomainStatus(){return http.get('/setting/cfDomain/status')}
export function cfDomainSaveToken(token){return http.put('/setting/cfDomain/token',{token})}
export function cfDomainClearToken(){return http.delete('/setting/cfDomain/token')}
export function cfDomainScan(){return http.get('/setting/cfDomain/scan')}
export function cfDomainOnboard(domain,dryRun){return http.post('/setting/cfDomain/onboard',{domain,dryRun})}
