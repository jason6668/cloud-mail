export function extractCode(item){
  if(!item) return ''
  const body=[item.text,strip(item.content)].filter(Boolean).join(' ')
  const subj=item.subject||''
  // 只认明确验证码语境，宁缺勿错：先正文后主题
  for(const raw of [body,subj]){
    if(!raw) continue
    const re=/(?:验证码|校验码|动态码|一次性(?:代码|密码)|verification code|security code|one[- ]time (?:code|password)|otp|passcode|code is|code:|code：)[^A-Za-z0-9]{0,24}([A-Za-z0-9]{4,8})\b/gi
    let m
    while((m=re.exec(raw))){
      const c=m[1]
      if(!/\d/.test(c)) continue
      if(/^(19|20)\d{2}$/.test(c)) continue // 年份
      if(/^\d{4}$/.test(c) && +c>=1900 && +c<=2099) continue
      return c
    }
    // 语境在码之后：123456 是您的验证码 / 123456 is your code
    const re2=/\b([A-Za-z0-9]{4,8})\b[^A-Za-z0-9]{0,16}(?:是您的验证码|为您的验证码|is your (?:verification )?code)/gi
    while((m=re2.exec(raw))){
      const c=m[1]
      if(!/\d/.test(c)) continue
      if(/^(19|20)\d{2}$/.test(c)) continue
      return c
    }
  }
  return ''
}
function strip(h){return h?String(h).replace(/<[^>]+>/g,' '):''}
export async function copyText(t){ await navigator.clipboard.writeText(t) }
export function download(name,content,type='text/plain'){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([content],{type})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000) }
