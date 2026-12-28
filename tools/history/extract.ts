import { problem } from './review.ts'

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
