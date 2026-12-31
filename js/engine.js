export const titles={1:'Крокодил',2:'Фанты',3:'Ассоциации',4:'HopHopQuiz',5:'PARTY MIX',6:'BigHopParty',7:'HopHopRapBattle'}
export const levels=['EASY','MEDIUM','HARD']
export function selectedLevels(value){
  if(value==='MIXED'||value==null)return [...levels]
  return levels.filter(level=>Array.isArray(value)?value.includes(level):value===level)
}
export const cats=['FAMILY','FRIENDS','PARTY','18+','UNDERGROUND']
export const shuffle=items=>{
  const result=[...items]
  for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}
  return result
}
export const norm=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')
export const reward=d=>(levels.indexOf(d)+1)*10
export function estimates(values,answer,max){
  // Compare exact base-ten integers at a shared scale, including decimal user input.
  function decimal(value){
    const [mantissa,exp='0']=String(value).toLowerCase().split('e')
    const [whole,fraction='']=mantissa.split('.')
    return {digits:BigInt((whole+fraction)||'0'),scale:fraction.length-Number(exp)}
  }
  const target=decimal(answer), entries=values.map(v=>v==null?null:decimal(v))
  const scale=Math.max(target.scale,...entries.filter(Boolean).map(v=>v.scale))
  const scaled=v=>v.digits*10n**BigInt(scale-v.scale)
  const expected=scaled(target)
  const distances=entries.map(v=>{if(!v)return null;const d=scaled(v)-expected;return d<0n?-d:d})
  const best=distances.reduce((m,d)=>d!==null&&(m===null||d<m)?d:m,null)
  return distances.map(d=>d!==null&&d===best?max:0)
}
export function splitPoints(total,count,cursor){
  const shares=Array(count).fill(Math.floor(total/count))
  for(let i=0;i<total%count;i++)shares[(cursor+i)%count]++
  return [shares,(cursor+total%count)%count]
}
export function rapScore(n,r,votes){return Math.min(n,r)+Math.min(n,votes.reduce((a,b)=>a+b,0))}
export function draw(s,key,items){
  if(!items.length)throw Error('Для выбранных условий нет карточек.')
  let used=s.used[key]??=[]
  let pool=items.filter(x=>!used.includes(x.id))
  if(!pool.length){const ids=new Set(items.map(x=>x.id));s.used[key]=used=used.filter(id=>!ids.has(id));pool=items}
  const picked=pool[Math.floor(Math.random()*pool.length)];used.push(picked.id);return picked
}
export function create(cfg,db){
  if(cfg.players.length===2)cfg={...cfg,duel:true,team:false,ranked:true}
  const people=cfg.players.map((p,i)=>({...p,id:i}))
  const ids=shuffle(people.map(p=>p.id))
  const sides=cfg.team?[0,1].map(t=>ids.filter(i=>people[i].team===t)):ids.map(i=>[i])
  const s={id:crypto.randomUUID(),contentRevision:2,cfg,people,sides,scores:sides.map(()=>0),contenders:sides.map((_,i)=>i),stageBag:[],used:{},rot:{},cursor:0,round:0,log:[],review:[],mc:{},beat:cfg.beat}
  nextStage(s,db);return s
}
const baseGames=s=>s.cfg.duel||s.cfg.team&&s.sides.every(m=>m.length>=2)?[1,2,3,4,7]:[1,2,3,4]
export const teamWords=s=>s.cfg.team&&(s.game===1||s.game===3)
function scheduleWordTurns(s){
  // A short tiebreak gives both teams one more turn.
  const cycles=s.tiebreak?1:Math.max(...s.order.map(side=>s.sides[side].length))
  s.order=Array.from({length:cycles},()=>s.order).flat()
  s.wordSchedule=true
}
export function restoreWordTurn(s){
  if(!teamWords(s)||s.wordSchedule||!['play','handoff'].includes(s.phase))return
  scheduleWordTurns(s)
  s.lastWordSide=s.side
  s.wordLeaders??={}
  s.wordLeaders[s.side]=s.actor
  if(s.turn===1){
    const first=s.order[0],remaining=s.rot[s.game+'-'+first]||[]
    const used=s.sides[first].filter(id=>!remaining.includes(id))
    if(used.length===1)s.wordLeaders[first]=used[0]
  }
  s.pending=null
}
function nextStage(s,db){
  const game=s.cfg.game;s.round++
  if(game===5||game===6){
    if(!s.stageBag.length)s.stageBag=shuffle(s.cfg.duel&&s.tiebreak?[4,7]:baseGames(s))
    s.game=s.stageBag.pop()
  }else s.game=game
  s.turn=0;s.phase='handoff';s.remaining=0;s.pending=null
  s.order=shuffle(s.contenders)
  if(s.cfg.duel&&[1,2,3].includes(s.game)&&s.order[0]===s.lastDuelSide)s.order.reverse()
  if(teamWords(s)){
    if(s.order[0]===s.lastWordSide)s.order.reverse()
    scheduleWordTurns(s)
  }
  if(s.game===4){
    s.qtype=(game===5||s.tiebreak)?shuffle(['exact','estimation'])[0]:'exact'
    s.qIndex=0;s.qSide=0;s.answers={};prepareQuiz(s,db)
  }else{
    if(s.game===7)s.order=Array.from({length:s.cfg.rapRounds||1},()=>[...s.order]).flat()
    if(s.game===2&&s.cfg.team){
      const size=Math.max(...s.order.map(t=>s.sides[t].length))
      s.order=Array.from({length:size},()=>[...s.order]).flat()
    }
    prepareTurn(s)
  }
}
function rotate(s,key,ids){
  if(!s.rot[key]?.length)s.rot[key]=shuffle(ids)
  return s.rot[key].pop()
}
function prepareTurn(s){
  s.side=s.order[s.turn];const team=s.sides[s.side]
  if(teamWords(s)){
    s.wordLeaders??={}
    const previous=team.indexOf(s.wordLeaders[s.side])
    s.actor=team[(previous+1)%team.length]
    s.wordLeaders[s.side]=s.actor
    s.lastWordSide=s.side
  }else s.actor=rotate(s,s.game+'-'+s.side,team)
  if(s.cfg.duel){s.lastDuelSide=s.side;s.soloBeat=s.cfg.beat||'Случайный'}
  s.skips=0;s.draft='';s.card=null;s.phase='handoff'
  s.remaining=1000*(s.game===7?300:s.cfg.time[s.game]);s.pending=null
}
function eligible(cfg,db,key,diff){
  const allowed=selectedLevels(diff)
  return db[key].filter(x=>cfg.cats.includes(x.audience)&&(key==='rap_words'||allowed.includes(x.difficulty)))
}
export function newCard(s,db){
  const key=s.game===2?'forfeits':'words'
  const members=s.cfg.team?s.sides[s.side]:s.people.map(p=>p.id)
  const pool=eligible(s.cfg,db,key,s.cfg.difficulty).filter(x=>!x.minParticipants||x.minParticipants<=members.length)
  s.card=draw(s,key,pool);s.pending=null
  if(s.game===2){
    let rest=shuffle(members.filter(i=>i!==s.actor))
    s.cast=[s.actor,...rest.slice(0,s.card.type==='group'?Math.max(2,Math.floor(Math.random()*rest.length)+1):s.card.type==='duo'?1:0)]
  }
}
export function block(s,db){
  const pool=eligible(s.cfg,db,'rap_words'),ids=new Set(pool.map(x=>x.id))
  const labels=new Set()
  s.block=[]
  for(let i=0;i<5;i++){
    const allowed=pool.filter(x=>!labels.has(norm(x.text)))
    let used=s.used.rap_words??=[]
    let choices=allowed.filter(x=>!used.includes(x.id))
    if(!choices.length){
      s.used.rap_words=used=used.filter(id=>!ids.has(id))
      choices=allowed
    }
    const card=choices[Math.floor(Math.random()*choices.length)]
    used.push(card.id);labels.add(norm(card.text));s.block.push(card.text)
  }
}
export function reveal(s,db){
  if(s.phase!=='handoff')return
  s.phase='play'
  if(s.game===7)block(s,db)
  else if(s.game!==4)newCard(s,db)
}
function award(s,side,n){if(s.cfg.ranked)s.scores[side]+=n}
function playerSide(s,id){return s.sides.findIndex(t=>t.includes(id))}
export function actionCard(s,db,action,id){
  if(s.phase!=='play'||![1,2,3].includes(s.game))return
  if(action==='skip'&&s.game!==2){if(s.skips===3)return;s.skips++}
  else if(action==='fault'||action==='skip')award(s,(s.game===2||s.cfg.duel)&&id!=null?playerSide(s,id):s.side,-10)
  else if(action==='ok'){
    if(s.game===2&&!s.cfg.team){
      const [shares,next]=splitPoints(10,s.cast.length,s.cursor);s.cursor=next
      ;[...s.cast].sort((a,b)=>a-b).forEach((v,i)=>award(s,playerSide(s,v),shares[i]))
    }else if(s.cfg.duel){
      award(s,s.side,10);award(s,1-s.side,10)
    }else{
      if(!s.cfg.team&&(id==null||id===s.actor))return
      award(s,s.side,10);if(!s.cfg.team)award(s,playerSide(s,id),10)
    }
  }else return
  newCard(s,db)
}
function quizCount(s){return s.cfg.game===5||s.tiebreak?1:s.cfg.quiz[s.qtype].count}
export function quizPool(cfg,db,type){
  const roundLevels=selectedLevels(cfg.quiz[type].diff)
  // Older saves used independent quiz settings, including an already drawn plan.
  const allowed=Array.isArray(cfg.difficulty)?roundLevels.filter(l=>cfg.difficulty.includes(l)):roundLevels
  const topic=cfg.topics?.[type]
  const pool=eligible(cfg,db,'quiz_'+type,allowed).filter(x=>!topic||topic==='Все темы'||x.topic===topic)
  if(cfg.duel&&type==='exact'){
    const pairs=allowed.filter(level=>pool.filter(x=>x.difficulty===level).length>=2)
    return pool.filter(x=>pairs.includes(x.difficulty))
  }
  return pool
}
function prepareQuiz(s,db){
  const exact=s.qtype==='exact',opts=s.cfg.quiz[s.qtype],key=exact?'quiz_exact':'quiz_estimation'
  const pool=quizPool(s.cfg,db,s.qtype)
  if(s.qSide===0&&s.qIndex===0){
    const available=[...new Set(pool.map(x=>x.difficulty))]
    s.plan=Array.from({length:quizCount(s)},()=>shuffle(available)[0])
    if(s.cfg.duel&&exact)s.firstQuestions=[]
    s.quizFirst=s.cfg.team?[...s.order].sort((a,b)=>a-b):[...s.order]
  }
  s.side=(exact||s.qIndex%2===0?s.quizFirst:[...s.quizFirst].reverse())[s.qSide]
  s.actor=null;s.phase='handoff';s.remaining=opts.seconds*1000;s.draft=''
  if(exact||s.qSide===0){
    const pairedId=s.cfg.duel&&exact&&s.qSide===1?s.firstQuestions[s.qIndex]:null
    s.card=draw(s,key,pool.filter(x=>x.difficulty===s.plan[s.qIndex]&&x.id!==pairedId))
    if(s.cfg.duel&&exact&&s.qSide===0)s.firstQuestions.push(s.card.id)
  }
}
export function quizAnswer(s,db,value,manual=false){
  if(s.game!==4||!['play','judge'].includes(s.phase))return
  const exact=s.qtype==='exact',c=s.card,max=reward(c.difficulty)
  if(exact){
    const correct=norm(value)!==''&&c.acceptedAnswers.some(x=>norm(x)===norm(value))
    if(!correct&&!manual&&norm(value)&&s.phase==='play'){s.phase='judge';s.draft=value;return}
    const points=norm(value)&&(manual||correct)?max:0
    award(s,s.side,points);s.review.push({q:c.question,a:c.acceptedAnswers[0],unit:'',entries:[[s.side,value,points]],why:c.explanation})
    if(++s.qIndex===quizCount(s)){s.qIndex=0;s.qSide++}
    if(s.qSide===s.order.length){
      if(s.cfg.game===5||s.tiebreak)return finishStage(s)
      s.qtype='estimation';s.qSide=0;s.answers={}
    }
  }else{
    s.answers[s.side]=value
    if(++s.qSide===s.order.length){
      const vals=s.quizFirst.map(id=>s.answers[id]);const pts=estimates(vals,c.answer,max)
      s.quizFirst.forEach((id,i)=>award(s,id,pts[i]))
      s.review.push({q:c.question,a:c.answer,unit:c.unit,entries:s.quizFirst.map((id,i)=>[id,vals[i],pts[i]]),why:c.explanation})
      s.answers={};s.qSide=0
      if(++s.qIndex===quizCount(s))return finishStage(s)
    }
  }
  prepareQuiz(s,db)
}
export function endTurn(s){
  if(s.phase!=='play'&&s.phase!=='perform')return
  if(++s.turn>=s.order.length)return finishStage(s)
  prepareTurn(s)
}
export function timeout(s,db){
  if(s.phase!=='play')return
  if(s.game===7){s.phase='mcHandoff';return}
  if(s.game===4)return quizAnswer(s,db,s.qtype==='exact'?'':null)
  endTurn(s)
}
export function judgeRap(s,n,r,v){if(s.phase==='perform'){award(s,s.side,rapScore(n,r,v));endTurn(s)}}
function finishStage(s){
  s.log.push({game:s.game,scores:[...s.scores]});s.phase='table'
}
export function advance(s,db){
  if(s.phase!=='table')return
  const max=Math.max(...s.scores.filter((_,i)=>s.contenders.includes(i)))
  const done=s.tiebreak|| (s.cfg.game===5?max>=s.cfg.goal:s.cfg.game===6?!s.stageBag.length:true)
  if(done&&s.cfg.ranked){
    const top=s.contenders.filter(i=>s.scores[i]===max)
    if(top.length===1||(s.cfg.duel&&[1,3].includes(s.cfg.game))){s.phase='end';return}
    s.contenders=top;s.tiebreak=true
    if([5,6].includes(s.cfg.game))s.stageBag=[]
  }else if(!s.cfg.ranked&&s.cfg.game!==5&&done){s.phase='end';return}
  nextStage(s,db)
}
