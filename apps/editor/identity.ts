import type { Archive, Person } from '../../packages/domain/schema.ts'
import type { Edit } from '../../tools/history/library.ts'

export function linkedRows(data:Archive,id:string) {
  return (['careers','entries','grants'] as const).flatMap(table=>data[table]
    .filter(r=>r.person===id).map(value=>({table,id:value.id,value})))
}

// 只產生裁決草稿，不直接改動原資料。合併仍需人工確認身分，拆分不複製出生地等屬性。
export function identityEdits(data:Archive,from:string,to:string,split?:string[]):Edit[] {
  const old=data.people.find(p=>p.id===from)
  const target=data.people.find(p=>p.id===to)
  if(!old || !to || to===from)throw Error('請指定兩個不同的人物編號')
  const linked=linkedRows(data,from)
  const rows=split?linked.filter(r=>split.includes(r.table+'/'+r.id)):linked
  const edits:Edit[]=rows.map(r=>({...r,value:{...r.value,person:to}}))
  if(split){
    if(target || !/^[a-zA-Z][\w-]{0,80}$/.test(to)) throw Error('請使用新的英數編號，以英文字母開頭')
    if(!rows.length) throw Error('請指定要拆出的履歷或名冊')
    const person:Person={id:to,name:old.name,original:old.original,source:rows[0].value.source}
    edits.unshift({table:'people',id:to,value:person})
  }else{
    if(!target) throw Error('請指定要保留的人物')
    if(rows.some(r=>'term' in r.value && data.entries.some(e=>e.person===to && 'term' in r.value && r.value.term===e.term)))
      throw Error('同屆已有資格，請檢查是否同名不同人')
    edits.push({table:'people',id:from,value:null})
  }
  return edits
}
