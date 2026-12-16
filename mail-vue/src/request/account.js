import http from '@/axios/index.js'

export function accountList(accountId, size) {
    return http.get('/account/list', {params: {accountId, size}});
}

export function accountAdd(email,token) {
    return http.post('/account/add', {email,token})
}

export function accountSetName(accountId,name) {
    return http.put('/account/setName', {name,accountId})
}

export function accountDelete(accountId) {
    return http.delete('/account/delete', {params: {accountId}})
}

export function accountSetAllReceive(accountId) {
    return http.put('/account/setAllReceive', {accountId})
}


export function accountBatchAdd(prefix,count,domain) {
    return http.post('/account/batchAdd', {prefix,count,domain})
}
export function accountSetRemark(accountId,remark,groupName){return http.put('/account/setRemark',{accountId,remark,groupName})}
export function accountExportData(){return http.get('/account/exportData')}
export function accountInactive(days){return http.get('/account/inactive',{params:{days}})}
export function accountBatchDelete(accountIds){return http.post('/account/batchDelete',{accountIds})}
