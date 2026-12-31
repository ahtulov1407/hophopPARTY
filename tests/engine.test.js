import {adapt} from '../js/content.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as E from '../js/engine.js'
const files=['words','forfeits','quiz_exact','quiz_estimation','rap_words']
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)))
const db=Object.fromEntries(files.map(k=>[k,adapt(k,read('data/r02/'+k+'.json'))]))
const cfg=(game,n=4,team=true)=>({game,players:Array.from({length:n},(_,i)=>({name:'И'+i,team:i%2})),team,cats:['FAMILY'],ranked:true,time:{1:30,2:30,3:30},difficulty:'MIXED',goal:10,quiz:Object.fromEntries(['exact','estimation'].map(k=>[k,{count:5,diff:'MIXED',seconds:15}]))})
for(const [i,key] of files.entries())test('Матрица и уникальность '+key,()=>{
 let r=db[key];assert.equal(new Set(r.map(x=>x.id)).size,r.length);assert.equal(new Set(r.map(x=>E.norm(x.text??x.question))).size,r.length)
 for(const c of E.cats){const items=r.filter(x=>x.audience===c);assert.equal(items.length,[120,40,30,30,100][i])
 if(i<4)assert.deepEqual(E.levels.map(l=>items.filter(x=>x.difficulty===l).length),[[40,40,40],[14,13,13],[10,10,10],[10,10,10]][i])}
})
test('Утверждённый FAMILY и пасхалка',()=>{assert.deepEqual(read('data/r02/words.json').slice(0,360),read('spec/r02/approved_360.json'));assert.equal(db.words.filter(x=>x.text==='Мёртвая шалава'&&x.audience==='UNDERGROUND'&&x.difficulty==='MEDIUM').length,1)})
for(const [a,b,x,y] of [[100,90,30,0],[80,100,0,30],[90,110,30,30],[100,100,30,30],[500,1000,30,0],[0,200,30,30],[999,null,30,0],[null,999,0,30],[null,null,0,0]])test('Оценка '+a+' / '+b,()=>assert.deepEqual(E.estimates([a,b],100,30),[x,y]))
for(const [n,r,a,w] of [[4,4,0,4],[4,4,3,7],[4,4,12,8],[8,6,10,14],[10,0,15,10],[20,20,80,40],[0,0,0,0]])test('Рэп '+[n,r,a],()=>assert.equal(E.rapScore(n,r,[a]),w))
test('Групповые награды',()=>{for(let n=2;n<=8;n++){let cursor=0,total=Array(n).fill(0);for(let turn=0;turn<n;turn++){const [s,c]=E.splitPoints(10,n,cursor);cursor=c;assert.equal(s.reduce((a,b)=>a+b),10);s.forEach((v,i)=>total[i]+=v)}assert.deepEqual(total,Array(n).fill(10))}})
test('Общий реестр и три пропуска',()=>{const s=E.create(cfg(1),db);E.reveal(s,db);const seen=new Set([s.card.id]);for(let i=0;i<3;i++){E.actionCard(s,db,'skip');seen.add(s.card.id)}assert.equal(seen.size,4);let last=s.card;E.actionCard(s,db,'skip');assert.equal(s.card,last)
 s.game=3;for(let i=0;i<116;i++){E.actionCard(s,db,'fault');assert.ok(!seen.has(s.card.id));seen.add(s.card.id);assert.equal(s.card.audience,'FAMILY')}assert.equal(s.scores[s.side],-1160);E.actionCard(s,db,'ok');assert.equal(s.used.words.length,1)})
test('Нормализация',()=>assert.equal(E.norm('  ПЁТР   ПЕРВЫЙ  '),'петр первый'))
test('Порядок числовых вопросов и скрытый черновик',()=>{let s=E.create(cfg(4),db);while(s.qtype==='exact'){E.reveal(s,db);E.quizAnswer(s,db,'')}const order=[]
 while(s.phase!=='table'){order.push(s.side);assert.equal(s.draft,'');E.reveal(s,db);E.quizAnswer(s,db,null)}
 const [a,b]=order;assert.deepEqual(order,[a,b,b,a,a,b,b,a,a,b])})
test('Ротация MC',()=>{let c=cfg(7,8);c.rapRounds=4;let s=E.create(c,db),seen=new Set();while(s.phase!=='table'){seen.add(s.actor);E.reveal(s,db);E.timeout(s,db);s.phase='perform';E.judgeRap(s,1,1,[1])}assert.equal(seen.size,8)})
for(let game=1;game<=7;game++)test('Партия до итогов G0'+game,()=>{
 for(let n=2;n<=8;n++)for(const team of [false,true]){
 if([6,7].includes(game)&&(!team||n<4))continue
 let s=E.create(cfg(game,n,team),db);let guard=0
 while(s.phase!=='end'&&guard++<3000){
   if(s.phase==='table'){E.advance(s,db);continue}
   assert.equal(s.phase,'handoff');E.reveal(s,db)
   if(s.game===4){let answer=s.side===0?(s.qtype==='exact'?s.card.acceptedAnswers[0]:s.card.answer):(s.qtype==='exact'?'':null);E.quizAnswer(s,db,answer)}
   else if(s.game===7){E.timeout(s,db);assert.equal(s.phase,'mcHandoff');s.phase='perform';E.judgeRap(s,s.side===0?2:0,0,[2])}
   else{if(s.side===0){E.actionCard(s,db,'ok',s.people.find(p=>p.id!==s.actor).id)}else E.actionCard(s,db,'fault');E.endTurn(s)}
 }
 assert.equal(s.phase,'end');if(game===6)assert.equal(new Set(s.log.slice(0,5).map(x=>x.game)).size,5)
 }
})
test('Ручной зачёт и истечение времени в точном раунде',()=>{let s=E.create(cfg(4),db);let id=s.side
 E.reveal(s,db);E.quizAnswer(s,db,'другой вариант');assert.equal(s.phase,'judge');assert.equal(s.scores[id],0)
 let points=E.reward(s.card.difficulty);E.quizAnswer(s,db,s.draft,true);assert.equal(s.scores[id],points)
 E.reveal(s,db);E.timeout(s,db);assert.equal(s.scores[id],points)
})
test('Смешанная сложность при узком тематическом фильтре',()=>{const c=cfg(4);c.topics={exact:'Спорт',estimation:'Все темы'};c.cats=['FRIENDS'];let s=E.create(c,db)
 while(s.phase!=='table'){if(s.qtype==='exact')assert.equal(s.card.topic,'Спорт');E.reveal(s,db);E.timeout(s,db)}
})
test('Равный счёт ведёт в равный дополнительный круг',()=>{let s=E.create(cfg(3),db);while(s.phase!=='table'){E.reveal(s,db);E.endTurn(s)}E.advance(s,db);assert.ok(s.tiebreak);assert.equal(s.order.length,2)
 E.reveal(s,db);E.actionCard(s,db,'ok');E.endTurn(s);assert.equal(s.phase,'handoff');E.reveal(s,db);E.endTurn(s);E.advance(s,db);assert.equal(s.phase,'end')})
test('Вне зачёта изменения очков отключены',()=>{let c=cfg(1);c.ranked=false;let s=E.create(c,db);E.reveal(s,db);E.actionCard(s,db,'fault');assert.deepEqual(s.scores,[0,0])})
test('Фанты, персональный отказ и ноль за незавершённое задание',()=>{let s=E.create(cfg(2,4,false),db);E.reveal(s,db);let id=s.people.find(p=>p.id!==s.actor).id;s.cast=[s.actor,id];E.actionCard(s,db,'skip',id);assert.equal(s.scores[s.sides.findIndex(t=>t.includes(id))],-10);const before=[...s.scores];E.timeout(s,db);assert.deepEqual(s.scores,before)})
test('Числовая ничья при десятичной записи, близкие ответы различимы',()=>{
 assert.deepEqual(E.estimates(['0.1','0.3'],0.2,30),[30,30])
 assert.deepEqual(E.estimates(['1.00000000000000001','1'],1,10),[0,10])
 assert.deepEqual(E.estimates(['-0.31','-.29'],-0.3,20),[20,20])
 assert.deepEqual(E.estimates(['0',null],0.001,10),[10,0])
})
test('Совместимые Unicode-формы',()=>assert.equal(E.norm('  ПЁТР  Ⅰ '),E.norm('Петр I')))
test('Рэп: ровно пять разных слов на границе пула, пять минут на ход',()=>{
 const s=E.create(cfg(7),db);assert.equal(s.remaining,300000)
 const set=db.rap_words.filter(x=>x.audience==='FAMILY');s.used.rap_words=set.slice(0,98).map(x=>x.id)
 E.reveal(s,db);assert.equal(new Set(s.block).size,5)
 assert.deepEqual(new Set(s.block.slice(0,2)),new Set(set.slice(98).map(x=>x.text)))
 E.block(s,db);assert.equal(s.remaining,300000);E.timeout(s,db);assert.equal(s.phase,'mcHandoff')
})
for(let mask=1;mask<8;mask++){
 const selected=E.levels.filter((_,bit)=>mask&(1<<bit))
 test('Колода '+selected.join('+'),()=>{
  for(const game of [1,2,3,4]){
   const c=cfg(game);c.difficulty=selected;c.cats=['FAMILY','PARTY']
   const s=E.create(c,db)
   if(game===4){
    for(const type of ['exact','estimation']){
     const expected=db['quiz_'+type].filter(x=>c.cats.includes(x.audience)&&selected.includes(x.difficulty))
     assert.deepEqual(E.quizPool(c,db,type),expected)
    }
    assert.ok(s.plan.every(l=>selected.includes(l)))
   }else{
    const expected=db[game===2?'forfeits':'words'].filter(x=>c.cats.includes(x.audience)&&selected.includes(x.difficulty)&&(!x.minParticipants||x.minParticipants<=2))
    const seen=new Set()
    for(const _ of expected){E.newCard(s,db);seen.add(s.card.id)}
    assert.deepEqual(seen,new Set(expected.map(x=>x.id)))
   }
  }
 })
}
test('Старые сохранения со строковыми настройками сложности',()=>{
 for(const old of ['MIXED',...E.levels]){
  const expected=old==='MIXED'?E.levels:[old]
  assert.deepEqual(E.selectedLevels(old),expected)
  const c=cfg(4);c.difficulty='HARD';c.quiz.exact.diff=old
  assert.deepEqual(new Set(E.quizPool(c,db,'exact').map(x=>x.difficulty)),new Set(expected))
 }
})
test('REM-005: порядок ведущих повторяется циклически и после равного счёта',()=>{
 for(const game of [1,3]){
  const s=E.create(cfg(game,6),db),hosts=[[],[]]
  let previous=null
  while(hosts[0].length<6||hosts[1].length<6){
   if(s.phase==='table')E.advance(s,db)
   assert.notEqual(s.side,previous)
   previous=s.side;hosts[s.side].push(s.actor)
   E.reveal(s,db);E.timeout(s,db)
  }
  for(const list of hosts){
   assert.equal(new Set(list.slice(0,3)).size,3)
   assert.deepEqual(list.slice(0,3),list.slice(3))
  }
 }
})
test('REM-005: восстановление второго хода из R02.1',()=>{
 const s=E.create(cfg(3,6),db)
 s.order=s.order.slice(0,2);delete s.wordSchedule;delete s.wordLeaders
 const first=s.order[0],firstHost=s.actor
 s.rot['3-'+first]=s.sides[first].filter(id=>id!==firstHost)
 E.reveal(s,db);E.endTurn(s);E.reveal(s,db);s.remaining=17500
 const snapshot=[s.side,s.actor,s.card.id,s.remaining]
 E.restoreWordTurn(s);E.restoreWordTurn(s)
 assert.equal(s.order.length,6)
 assert.deepEqual([s.side,s.actor,s.card.id,s.remaining],snapshot)
 E.timeout(s,db)
 assert.equal(s.side,first);assert.notEqual(s.actor,firstHost)
})
test('REM-005: индивидуальный режим требует угадавшего',()=>{
 for(const game of [1,3]){
  const s=E.create(cfg(game,6,false),db);E.reveal(s,db)
  const id=s.card.id,actor=s.actor,guesser=s.people.find(p=>p.id!==actor).id
  E.actionCard(s,db,'ok');assert.equal(s.card.id,id);assert.ok(s.scores.every(n=>n===0))
  E.actionCard(s,db,'ok',guesser)
  assert.equal(s.scores[s.side],10)
  assert.equal(s.scores[s.sides.findIndex(side=>side.includes(guesser))],10)
 }
})
test('DUEL: одна пара для всех режимов, имена и личный счёт',()=>{
 for(let game=1;game<=7;game++){
  const s=E.create(cfg(game,2,true),db)
  assert.ok(s.cfg.duel);assert.equal(s.cfg.team,false)
  assert.deepEqual(s.sides.map(x=>x.length),[1,1])
  assert.deepEqual(s.people.map(p=>p.name),['И0','И1'])
 }
})
for(const game of [1,3])test('DUEL G0'+game+': ход, штраф нарушителю, общий результат',()=>{
 const s=E.create(cfg(game,2),db)
 const first=s.side
 E.reveal(s,db);s.remaining=12345
 const host=s.actor
 for(let i=0;i<3;i++)E.actionCard(s,db,'ok')
 assert.deepEqual(s.scores,[30,30]);assert.equal(s.remaining,12345);assert.equal(s.actor,host)
 for(let i=0;i<3;i++)E.actionCard(s,db,'skip')
 const id=s.card.id;E.actionCard(s,db,'skip');assert.equal(s.card.id,id)
 E.actionCard(s,db,'fault',s.sides[1-first][0]);assert.equal(s.scores[1-first],20)
 E.timeout(s,db);assert.equal(s.side,1-first);assert.notEqual(s.actor,host)
 E.reveal(s,db);E.actionCard(s,db,'fault',host);E.timeout(s,db);E.advance(s,db)
 assert.equal(s.phase,'end');assert.deepEqual(s.scores,[20,20])
})
test('DUEL: сольные и парные фанты, персональный отказ, таймаут',()=>{
 for(const size of [1,2]){
  const filtered={...db,forfeits:db.forfeits.filter(x=>x.minParticipants===size)}
  const s=E.create(cfg(2,2),filtered);E.reveal(s,filtered)
  assert.equal(s.cast.length,size)
  const refuser=s.cast[size-1],side=s.sides.findIndex(x=>x.includes(refuser))
  E.actionCard(s,filtered,'skip',refuser);assert.equal(s.scores[side],-10)
  const before=[...s.scores]
  E.actionCard(s,filtered,'ok')
  assert.deepEqual(s.scores.map((n,i)=>n-before[i]),size===2?[5,5]:before.map((_,i)=>s.side===i?10:0))
  const points=[...s.scores];E.timeout(s,filtered);assert.deepEqual(s.scores,points)
 }
})
test('DUEL: разные парные вопросы при узкой базе, все комбинации сложности',()=>{
 for(let mask=1;mask<8;mask++){
  const c=cfg(4,2);c.difficulty=E.levels.filter((_,bit)=>mask&(1<<bit))
  const small={...db,quiz_exact:E.levels.flatMap(level=>db.quiz_exact.filter(x=>x.audience==='FAMILY'&&x.difficulty===level).slice(0,2))}
  const s=E.create(c,small),first=[]
  while(s.qtype==='exact'){
   const {id,difficulty}=s.card
   assert.ok(c.difficulty.includes(difficulty))
   if(s.qSide===0)first.push({id,difficulty})
   else{assert.equal(first[s.qIndex].difficulty,difficulty);assert.notEqual(first[s.qIndex].id,id)}
   E.reveal(s,small);E.quizAnswer(s,small,'')
  }
  assert.equal(first.length,c.quiz.exact.count)
  const order=[]
  while(s.phase!=='table'){
   const before=s.card.id
   order.push(s.side);assert.equal(s.draft,'')
   E.reveal(s,small);E.quizAnswer(s,small,null)
   if(s.qSide===1)assert.equal(s.card.id,before)
  }
  const [a,b]=order;assert.deepEqual(order,[a,b,b,a,a,b,b,a,a,b])
 }
})
test('DUEL: цикл пяти дисциплин, честное завершение раунда и тай-брейк',()=>{
 for(const game of [5,6]){
  const c=cfg(game,2);c.goal=500
  const s=E.create(c,db),stages=[]
  for(let stage=0;stage<5;stage++){
   stages.push(s.game)
   const turns=[0,0]
   while(s.phase!=='table'){
    turns[s.side]++;E.reveal(s,db)
    if(s.game===7){E.timeout(s,db);s.phase='perform';E.judgeRap(s,1,1,[1])}
    else E.timeout(s,db)
   }
   assert.equal(turns[0],turns[1])
   if(stage===4)s.cfg.goal=1
   E.advance(s,db)
  }
  assert.deepEqual(new Set(stages),new Set([1,2,3,4,7]))
  assert.ok(s.tiebreak&&[4,7].includes(s.game))
  while(s.phase!=='table'){
   E.reveal(s,db)
   if(s.game===7){E.timeout(s,db);s.phase='perform';E.judgeRap(s,2,s.side===0?2:0,[0])}
   else E.quizAnswer(s,db,s.side===0?(s.qtype==='exact'?s.card.acceptedAnswers[0]:s.card.answer):(s.qtype==='exact'?'':null))
  }
  E.advance(s,db);assert.equal(s.phase,'end');assert.ok(s.scores[0]>s.scores[1])
 }
})
