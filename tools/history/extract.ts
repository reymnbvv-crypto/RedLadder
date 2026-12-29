import { Converter } from 'opencc-js/cn2t'
import type { Edit } from './library.ts'
import {originalLists} from '../../packages/domain/events.ts'

export function problem(body:string, expected?:number) {
  if (!body.trim() || /(?:^|\s)(nan|null|undefined)(?=\s|$)/i.test(body)) return '來源缺文'
  if (/[?？�□]/u.test(body)) return '姓名或正文缺字'
  if (expected && body.trim().split(/\s+/u).length !== expected) return '名額不符'
  return ''
}

// 保留原字形和行內序位。人工確認身分後才分配永久識別碼。
export function nominees(text:string,count:number) {
  const issue=problem(text,count)
  if(issue) throw Error(issue)
  return text.trim().split(/\s+/u).map((word,i)=>{
    const match=word.match(/^([\p{Script=Han}·]+)(?:（([^（）]+)）)?$/u)
    if(!match) throw Error('姓名格式待查 '+word)
    return {original:match[1],hint:match[2],position:i+1}
  })
}

export function intervals(text:string) {
  // 年表與逐行履歷。段落內括註的兼讀經歷先留給審核。
  const main=text.replace(/[（(][^()（）]*[）)]/gu,'')
  const pattern=/(\d{4}(?:\.\d{2})?)年?[-－](\d{4}(?:\.\d{2})?)年?\s*/gu
  const hits=Array.from(main.matchAll(pattern))
  return hits.map((m,i)=>({start:m[1].replace('.','-'),end:m[2].replace('.','-'),
    text:main.slice(m.index+m[0].length,hits[i+1]?.index).trim()}))
}

type Target={prefix:string;person:string}|{prefix:string;term:number;rank:'委員'|'候補委員'}
let convert:ReturnType<typeof Converter>
export function candidates(body:string,source:string,target:Target,count?:number,lists=originalLists):Edit[] {
  convert ??= Converter({from:'cn',to:'tw'})
  const edits:Edit[]=[]
  if ('person' in target) {
    const rows=intervals(body)
    if (!rows.length || rows.some(r=>!r.text)) throw Error('缺少可解析的主線履歷')
    for (const [i,row] of rows.entries()) {
      const id=target.prefix+'-'+(i+1)
      const role=convert(row.text)
      const type=/學習|研究生|學生/.test(role)?'學習':/書記|部長|市長|主任/.test(role)?'任職':'工作'
      edits.push({table:'careers',id,value:{id,source,person:target.person,start:row.start,end:row.end,role,type}})
    }
  }else{
    const {term,rank,prefix}=target
    const event=lists.find(row=>row.source===source&&row.term===term)
    if(!event)throw Error('缺少對應的當選事件與名單來源')
    const expected=rank==='委員'?event.members:event.alternates
    if(!expected)throw Error('該屆無此名額')
    if (count!==undefined && count!==expected)throw Error('名額不符')
    for(const {original,hint,position} of nominees(body,expected)){
      const id=prefix+'-'+position
      const person=id+'-person'
      const name=convert(original)
      const annotation=hint?convert(hint):undefined
      edits.push({table:'people',id:person,value:{id:person,source,original,name,hint:annotation}})
      edits.push({table:'entries',id,value:{id,source,term,rank,position,person,annotation}})
    }
  }
  return edits
}
