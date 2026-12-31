export const files=['words','forfeits','quiz_exact','quiz_estimation','rap_words']
export function adapt(key,rows){
 return rows.map(row=>{
  const card={...row,audience:row.category}
  if(key==='forfeits'){card.minParticipants=row.playersRequired;card.type=row.playersRequired===2?'duo':'solo'}
  return card
 })
}
export async function loadContent(revision){
 const entries=await Promise.all(files.map(async key=>{
  const path=revision===2?'./data/r02/':'./data/'
  const response=await fetch(path+key+'.json')
  if(!response.ok)throw Error('Ошибка загрузки базы '+key)
  const rows=await response.json()
  return [key,revision===2?adapt(key,rows):rows]
 }))
 return Object.fromEntries(entries)
}
