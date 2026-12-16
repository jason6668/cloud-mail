export function extractCode(item){
  if(!item) return ''
  const raw=[item.subject,item.text,strip(item.content)].filter(Boolean).join(' ')
  const near=raw.match(/(?:验证码|校验码|动态码|code|verification|otp)[^A-Za-z0-9]{0,20}([A-Za-z0-9]{4,8})\b/i)
  if(near && /\d/.test(near[1])) return near[1]
  const m=raw.match(/\b(\d{4,8})\b/)
  return m?m[1]:''
}
function strip(h){return h?String(h).replace(/<[^>]+>/g,' '):''}
export async function copyText(t){ await navigator.clipboard.writeText(t) }
export function download(name,content,type='text/plain'){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([content],{type})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000) }
