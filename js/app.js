import * as E from './engine.js?v=2.3'
import {read,write,prefs,setPrefs} from './storage.js'
import {beats,unlock,cue,startBeat,stopBeat} from './audio.js'
import {files,loadContent} from './content.js'
const root=document.querySelector('#app')
const icons=['','🐊','🎭','💬','🧠','🎲','🏆','🎤'],avatars=['🦊','🐼','🦁','🐸','🦉','🐙','🐯','🐧']
const rules={1:'Показывай жестами и мимикой, без слов и звуков. За ход можно пропустить три карточки. Угадано — 10 PP, нарушение — минус 10.',2:'Выполняйте задания указанным составом. Организатор подтверждает выполнение. За задание 10 PP, за пропуск или отказ −10 PP. Время истекло — 0.',3:'Объясняй словами или жестами. Само слово, однокоренные слова и прямой перевод запрещены. Три пропуска, за нарушение −10 PP.',4:'Сначала ответьте текстом, затем оцените число. Вторая половина проходит с закрытыми ответами. Ближайший ответ получает всю награду, при равенстве — каждый лидер.',5:'Одна случайная дисциплина на круг. Играйте до цели PP и завершите круг для всех соперников.',6:'Пять дисциплин в случайном порядке. Суммируйте PP после каждого этапа.',7:'MC отворачивается. Команда пишет текст за 300 секунд. Затем MC читает его без ограничения времени. Рифмы считает организатор, артистизм оценивают соперники.'}
const duelRules={1:'Ведущий показывает, соперник угадывает. За ответ оба получают по 10 PP. Три пропуска за ход, нарушение −10 PP нарушителю.',2:'Задание подтверждает второй игрок. За сольное выполнение — 10 PP, за парное — по 5 PP. Отказавшийся теряет 10 PP.',3:'Объясняйте без однокоренных слов и прямого перевода. За ответ оба получают по 10 PP. Три пропуска за ход, нарушение −10 PP нарушителю.',7:'Каждый MC выбирает бит и сам пишет текст за 300 секунд. Выступление без таймера. PP — зарифмованные строки плюс артистизм по оценке соперника.'}
const gameRules=(id,duel)=>duel&&duelRules[id]||rules[id]
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const opt=(values,v)=>values.map(x=>'<option '+(String(x)===String(v)?'selected':'')+'>'+esc(x)+'</option>').join('')
const btn=(a,t,cl='',attrs='')=>'<button data-a="'+a+'" class="'+cl+'" '+attrs+'>'+t+'</button>'
const select=(id,label,values,v)=>'<label>'+label+'<select id="'+id+'">'+opt(values,v)+'</select></label>'
const check=(id,t,on)=>'<label class="check"><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'> '+esc(t)+'</label>'
const $=id=>document.getElementById(id),val=id=>$(id).value,num=id=>Number(val(id))
let settings={sound:true,vib:true,...prefs()},s,history,db,original,current,custom,view='games',game=5,setup,deadline=0,held=false,playing=false,editKey='words',editId='',editSearch=''
function historyRow(){return {id:s.id,duel:!!s.cfg.duel,game:s.cfg.game,date:Date.now(),rows:s.scores.map((points,i)=>({name:side(i),points}))}}
const save=()=>{
  const values={active:s?structuredClone(s):null}
  if(s?.phase==='end'&&!history.some(x=>x.id===s.id)){history=[historyRow(),...history].slice(0,20);values.history=structuredClone(history)}
  return write(values).catch(error)
}
function error(e){let p=$('problem');if(!p){p=document.createElement('p');p.id='problem';p.className='warning';root.prepend(p)}p.textContent=e.message||String(e)}
const name=i=>s.people[i].avatar+' '+s.people[i].name
const side=i=>s.cfg.team?'Команда '+['А','Б'][i]:name(s.sides[i][0])
function signal(k){if(settings.sound){try{unlock();cue(k)}catch{}}if(settings.vib)navigator.vibrate?.(k==='fault'?[45,50,45]:25)}
function tile(n){return btn('g'+n,(n===5?'<span class="dice-art" aria-hidden="true"><i>⚄</i><i>⚁</i></span>':n===6?'<span class="trophy-art" aria-hidden="true">🏆</span>':'')+'<span class="art">'+icons[n]+'</span><strong>'+E.titles[n]+'</strong>','tile')}
function roster(){return s.cfg.team?'<details><summary>Состав команд</summary>'+s.sides.map((ids,i)=>'<p><b>'+esc(side(i))+'</b><br>'+ids.map(id=>esc(name(id))).join(' · ')+'</p>').join('')+'</details>':''}
function board(){return [...s.scores.keys()].sort((a,b)=>s.scores[b]-s.scores[a]).map(i=>'<div class="score"><span>'+esc(side(i))+'</span><b>'+s.scores[i]+' PP</b></div>').join('')}
function page(html,nav=false){
  root.innerHTML='<header><b>hop<i>hop</i>PARTY</b><small>R02.3 · PINK UNDERGROUND</small></header>'+(nav?'<nav>'+['games','history','settings'].map((v,i)=>btn(v,['Игры','История','Настройки'][i],v===view?'current':'')).join('')+'</nav>':'')+'<section>'+html+'</section>'
}
function home(){
  page((s?'<div class="panel"><h2>Партия сохранена</h2><p>'+esc(E.titles[s.cfg.game])+'</p>'+btn('resume','Продолжить','prime')+' '+btn('abandon','Удалить партию')+'</div>':'')+'<h1>Игры</h1><div class="hero">'+tile(5)+tile(6)+'</div>'+[1,2,3,4,7].map(tile).join(''),true)
}
function defaultSetup(){
  let players=(settings.players||avatars.slice(0,4).map((avatar,i)=>({avatar,name:'Игрок '+(i+1),team:i%2}))).map(p=>({...p}))
  return {game,players,team:[6,7].includes(game),random:true,cats:[...settings.cats||E.cats.slice(0,3)],difficulty:[...E.levels],time:{1:60,2:60,3:60},goal:200,ranked:true,quiz:{exact:{count:5,seconds:30,diff:[...E.levels]},estimation:{count:5,seconds:30,diff:[...E.levels]}},topics:{exact:'Все темы',estimation:'Все темы'},beat:'Случайный',rapRounds:1}
}
const scopes=()=>E.cats.map((c,i)=>check('cat'+i,c,setup.cats.includes(c))).join('')
function difficultyChecks(prefix,values){
 return '<fieldset class="difficulty"><legend>Сложность</legend>'+E.levels.map(l=>check(prefix+l,l,values.includes(l))).join('')+'</fieldset>'
}
const readLevels=prefix=>E.levels.filter(l=>$(prefix+l).checked)
function difficultyMessage(){
 if(!$('diffEASY'))return ''
 const levels=readLevels('diff')
 if(!levels.length)return 'Выберите хотя бы один уровень сложности.'
 for(const [type,round] of [['exact','I'],['estimation','II']]){
  if($(type+'diffEASY')&&!readLevels(type+'diff').some(l=>levels.includes(l)))
   return 'Выберите в раунде '+round+' хотя бы один уровень из сложности колоды.'
 }
 return ''
}
function updateStart(){
 const message=difficultyMessage()
 root.querySelector('[data-a="start"]').disabled=Boolean(message)
 $('difficultyNotice').textContent=message
}
function configure(){
 const duel=setup.players.length===2
 const comp=[5,6].includes(game),quiz=comp||game===4
 page(btn('games','‹ Игры')+'<h1>'+E.titles[game]+'</h1><p>'+gameRules(game,duel)+'</p><fieldset><legend>Компания</legend>'+setup.players.map((p,i)=>'<div class="players"><select aria-label="Аватар '+(i+1)+'" id="av'+i+'">'+opt(avatars,p.avatar)+'</select><input id="p'+i+'" aria-label="Имя '+(i+1)+'" maxlength="28" value="'+esc(p.name)+'">'+(duel?'':'<select aria-label="Команда '+(i+1)+'" id="t'+i+'" '+(!setup.team||setup.random?'disabled':'')+'>'+opt(['А','Б'],['А','Б'][p.team])+'</select>')+'</div>').join('')+btn('add','+ Игрок','',' '+(setup.players.length===8?'disabled':''))+' '+btn('remove','− Игрок','',setup.players.length===2?'disabled':'')+(duel?'<p><b>DUEL</b> · два личных счёта PP</p>':[6,7].includes(game)?'<p>Командная игра · минимум 2 × 2</p>':check('team','Две команды',setup.team))+(!duel&&setup.team?check('random','Случайный состав команд',setup.random):'')+'</fieldset><fieldset><legend>Колода</legend>'+scopes()+'<small>FRIENDS и PARTY содержат утверждённые карточки с ненормативной лексикой. 18+ и UNDERGROUND включайте после устного согласия всех совершеннолетних участников.</small>'+(game===7?'':difficultyChecks('diff',setup.difficulty))+'</fieldset>'+(duel?'':check('ranked','Вести счёт PP',setup.ranked))+(game===5?'<label>Цель PP<input id="goal" type="number" min="1" list="goals" value="'+setup.goal+'"><datalist id="goals">'+opt([100,200,300,500,1000],0)+'</datalist></label>':'')+
 [1,2,3].filter(n=>comp||n===game).map(n=>select('time'+n,E.titles[n]+' · секунды',[30,60,90,120],setup.time[n])).join('')+
 (quiz?['exact','estimation'].map((k,i)=>'<details><summary>Квиз · '+['Точный ответ','Оценка числа'][i]+'</summary>'+(game!==5?select(k+'count','Вопросов',[5,10,15,20],setup.quiz[k].count):'')+select(k+'sec','Секунд на ответ',[15,30,60],setup.quiz[k].seconds)+difficultyChecks(k+'diff',setup.quiz[k].diff)+select(k+'topic','Тематика',['Все темы',...new Set(db['quiz_'+k].map(x=>x.topic).filter(Boolean))],setup.topics[k])+'</details>').join(''):'')+([5,6,7].includes(game)?select('beat','Инструментальный бит',['Случайный',...Object.keys(beats)],setup.beat):'')+([6,7].includes(game)?select('rapRounds',duel?'Рэп · выступлений каждого игрока':'Рэп · выступлений каждой команды',[1,2,3,4],setup.rapRounds):'')+'<div id="difficultyNotice" role="status"></div><div class="actions">'+btn('start','Начать партию','prime')+'</div>')
 updateStart()
}
function collect(){
 setup.players.forEach((p,i)=>Object.assign(p,{name:val('p'+i).trim(),avatar:val('av'+i),team:$('t'+i)?Number(val('t'+i)==='Б'):p.team}))
 if($('team'))setup.team=$('team').checked
 if($('random'))setup.random=$('random').checked
 setup.cats=E.cats.filter((_,i)=>$('cat'+i).checked)
 if($('diffEASY'))setup.difficulty=readLevels('diff')
 if($('ranked'))setup.ranked=$('ranked').checked
 if($('goal'))setup.goal=num('goal')
 for(let n of [1,2,3])if($('time'+n))setup.time[n]=num('time'+n)
 for(const k of ['exact','estimation'])if($(k+'sec'))setup.quiz[k]={count:$(k+'count')?num(k+'count'):1,seconds:num(k+'sec'),diff:readLevels(k+'diff')}
 for(const k of ['exact','estimation'])if($(k+'topic'))setup.topics[k]=val(k+'topic')
 if($('rapRounds'))setup.rapRounds=num('rapRounds')
 if($('beat'))setup.beat=val('beat')
}
function start(){
 collect()
 const issue=difficultyMessage();if(issue)throw Error(issue)
 if(setup.players.some(p=>!p.name)||!setup.cats.length)throw Error('Введите имена всех игроков и включите хотя бы одну категорию.')
 setup.duel=setup.players.length===2
 if([6,7].includes(game)&&!setup.duel&&setup.players.length<4)throw Error('Нужно минимум четыре игрока.')
 if(game===5&&(!Number.isSafeInteger(setup.goal)||setup.goal<1))throw Error('Введите положительную целую цель PP.')
 if(!setup.duel&&setup.team){
  if(setup.random)E.shuffle(setup.players).forEach((p,i)=>p.team=i%2)
  let a=setup.players.filter(p=>p.team===0).length
  if(Math.abs(setup.players.length-2*a)>1)throw Error('Составы команд могут отличаться максимум на одного игрока.')
 }
 if([4,5,6].includes(game))for(const k of ['exact','estimation']){
   const pool=E.quizPool(setup,db,k)
   if(!pool.length)throw Error('Для раунда '+(k==='exact'?'I':'II')+' нет вопросов. Измените тематику, категорию или сложность.')
 }
 settings.players=structuredClone(setup.players);setPrefs(settings)
 s=E.create(setup,db);held=false;view='play';signal('start');save();render()
}
function liveClock(){return '<div class="clock" id="clock"></div>'}
function capture(){if(deadline){s.remaining=Math.max(0,deadline-Date.now());deadline=0}}
function pause(){if(view!=='play'||!s)return;capture();held=true;stopBeat();playing=false;save();render()}
function gameScreen(){
 let body='',phase=s.phase
 if(held){page('<h1>Пауза</h1><p>Передайте телефон нужному участнику.</p>'+btn('unpause','Продолжить','prime')+' '+btn('home','В меню'));return}
 let title='<p class="tag">'+(s.cfg.duel?'DUEL · ':'')+esc(E.titles[s.cfg.game])+' · ЭТАП '+s.round+'</p><h2>'+icons[s.game]+' '+E.titles[s.game]+'</h2>'
 if(phase==='handoff'){
   body='<div class="secret"><small>Передайте телефон</small><p>'+esc(s.game===7&&!s.cfg.duel?'Авторам · '+side(s.side):s.game===4?side(s.side):name(s.actor))+'</p>'+(s.game===7&&!s.cfg.duel?'<p>MC '+esc(name(s.actor))+' отворачивается.</p>':'')+'</div>'+(s.cfg.team?'<p>'+esc(side(s.side))+' · '+s.sides[s.side].map(id=>esc(name(id))).join(' · ')+'</p>':'')+roster()+'<p>'+gameRules(s.game,s.cfg.duel)+'</p>'+btn('reveal','Телефон у меня','prime')
 }else if(phase==='table'||phase==='end'){
   body='<h2>'+(phase==='end'?'Итоги партии':'Итоги этапа')+'</h2>'+board()+roster()+'<div class="actions">'+(phase==='end'?btn('finish','В историю','prime'):btn('advance','Дальше','prime'))+'</div>'
   if(phase==='end'){
     if(s.cfg.duel)body='<h3>'+ (s.scores[0]===s.scores[1]?'Ничья':'Победитель · '+esc(side(s.scores[0]>s.scores[1]?0:1)))+'</h3>'+body
     body+=review(s.review)
   }
 }else if(phase==='judge'){
   body='<div class="panel"><h3>Решение организатора</h3><p>'+esc(s.card.question)+'</p><p>Ответ: '+esc(s.draft)+'</p><small>Ответ отличается от словаря.</small></div>'+btn('manual','Засчитать','prime')+' '+btn('wrong','0 PP')
 }else if(phase==='mcHandoff'){body='<div class="secret">'+(s.cfg.duel?'Время писать истекло. Выступает':'Передайте телефон MC')+'<br>'+esc(name(s.actor))+'</div>'+btn('perform','Начать выступление','prime')
 }else if(phase==='perform'){
   body='<p>'+esc(name(s.actor))+' · '+esc(s.activeBeat)+'</p><div class="secret" style="white-space:pre-wrap">'+esc(s.draft||'Свободный фристайл')+'</div>'+btn('music',playing?'Остановить бит':'Включить бит')+
   '<fieldset><legend>Оценка выступления</legend>'+numberField('lines','Исполнено строк')+numberField('rhymes','Из них зарифмовано')+s.sides[1-s.side].map(i=>numberField('vote'+i,'Артистизм · '+name(i))).join('')+'</fieldset>'+btn('rapdone','Зафиксировать PP','prime')
 }else if(phase==='play'){
   body=liveClock()+'<p>'+esc(s.game===4?side(s.side):name(s.actor))+'</p>'
   if(E.teamWords(s))body=liveClock()+'<p>'+esc(side(s.side))+' · Ведущий: '+esc(name(s.actor))+'</p>'
   if(s.game===7){if(s.cfg.duel)body+=select('soloBeat','Бит для выступления',['Случайный',...Object.keys(beats)],s.soloBeat);body+='<div class="secret">'+s.block.map(esc).join(' · ')+'</div>'+btn('block','Другие пять слов')+'<label>Текст для MC<textarea id="draft">'+esc(s.draft)+'</textarea></label>'}
   else if(s.game===4){body+='<small>Раунд '+(s.qtype==='exact'?'I · Точный ответ':'II · Оценка числа')+' · вопрос '+(s.qIndex+1)+'</small><div class="secret">'+esc(s.card.question)+'</div><label>'+esc(s.card.unit||'Ваш ответ')+'<input autocomplete="off" id="draft" '+(s.qtype==='estimation'?'inputmode="decimal"':'')+' value="'+esc(s.draft)+'"></label>'+btn('submit','Зафиксировать ответ','prime')+' '+btn('blank','Без ответа')}
   else{
     body+='<div class="secret">'+esc(s.card.text)+'</div>'
     if(s.game===2)body+='<p>Исполняют: '+s.cast.map(i=>esc(name(i))).join(', ')+'</p>'
     if(s.cfg.duel&&s.game===2)body+='<p>Подтверждает: '+esc(side(1-s.side))+'</p>'
     if(s.pending){body+='<h3>'+(s.pending==='ok'?'Кто угадал?':s.pending==='fault'?'Кто нарушил правило?':'Кто отказался?')+'</h3><div class="actions">'+(s.pending==='ok'?s.people.map(p=>p.id).filter(i=>i!==s.actor):s.pending==='fault'?s.people.map(p=>p.id):s.cast).map(i=>btn('person'+i,esc(name(i)))).join('')+'</div>'+btn('backcard','Назад')}
     else body+='<div class="actions">'+btn('ok',s.game===2?'Подтвердить выполнение':'Угадано','prime')+btn('skip','Пропустить '+(s.game===2?'−10 PP':'('+s.skips+'/3)'),'',s.game!==2&&s.skips>=3?'disabled':'')+(s.game!==2?btn('fault','Нарушение −10 PP'):'')+btn('endturn','Завершить ход')+'</div>'
   }
 }
 page(title+body+(!['end','table'].includes(phase)?'<div class="actions">'+btn('pause','Пауза')+'</div>':'')+(!s.cfg.ranked&&phase!=='end'?btn('early','Завершить партию'):''))
 if(phase==='play'){if(!deadline)deadline=Date.now()+s.remaining;clockText()}
}
function numberField(id,label){return '<label>'+esc(label)+'<input type="number" min="0" step="1" id="'+id+'" value="'+esc(s.rating?.[id]??0)+'"></label>'}
function review(items){return items?.length?'<details><summary>Разбор квиза · '+items.length+'</summary>'+items.map(x=>'<p><b>'+esc(x.q)+'</b><br>'+esc(x.a)+' '+esc(x.unit)+'<br>'+x.entries.map(([id,v,p])=>esc(side(id))+': '+esc(v??'—')+' ('+p+' PP)').join(' · ')+'<br><small>'+esc(x.why)+'</small></p>').join('')+'</details>':''}
function clockText(){if($('clock'))$('clock').textContent=Math.ceil(Math.max(0,deadline-Date.now())/1000)+' с'}
let lastSec
setInterval(()=>{
 if(!deadline||!s||held)return
 let sec=Math.ceil((deadline-Date.now())/1000);clockText()
 if(sec!==lastSec){lastSec=sec;if(sec>0&&sec%5===0){s.remaining=Math.max(0,deadline-Date.now());save()}if(sec<=5&&sec>0)signal('tick')}
 if(sec<=0){deadline=0;s.remaining=0;E.timeout(s,db);save();render()}
},120)
function render(){
 if(view==='games')home()
 if(view==='setup')configure()
 if(view==='play')gameScreen()
 if(view==='history')page('<h1>История</h1>'+(history.length?history.map(h=>'<div class="panel"><small>'+esc(new Date(h.date).toLocaleString('ru'))+'</small><h3>'+(h.duel?'DUEL · ':'')+esc(E.titles[h.game])+'</h3>'+h.rows.map(r=>'<div class="score"><span>'+esc(r.name)+'</span><b>'+r.points+' PP</b></div>').join('')+'</div>').join(''):'<p>Здесь появятся последние 20 завершённых партий.</p>'),true)
 if(view==='settings')page('<h1>Настройки</h1>'+check('sound','Звук',settings.sound)+check('vib','Вибрация',settings.vib)+btn('editor','Редактор карточек')+'<p class="muted">MONARCHY UNDERGROUND SOFTWARE</p>',true)
 if(view==='editor')editor()
}
const field=k=>k.startsWith('quiz')?'question':'text'
function editor(){
 const rows=db[editKey].filter(x=>E.norm(x[field(editKey)]).includes(E.norm(editSearch))).slice(0,100)
 const item=db[editKey].find(x=>x.id===editId)
 page(btn('settings','‹ Настройки')+'<h2>Редактор карточек</h2>'+select('collection','База',files,editKey)+'<label>Поиск<input id="search" value="'+esc(editSearch)+'"></label>'+btn('find','Найти')+'<label>Карточка<select id="cardid"><option value="">Новая карточка</option>'+[...new Set([...(item?[item]:[]),...rows])].map(r=>'<option value="'+esc(r.id)+'" '+(r.id===editId?'selected':'')+'>'+esc(r[field(editKey)])+'</option>').join('')+'</select></label><label>Текст<textarea id="cardtext">'+esc(item?.[field(editKey)])+'</textarea></label>'+select('aud','Категория',E.cats,item?.audience||'FAMILY')+(editKey!=='rap_words'?select('level','Сложность',E.levels,item?.difficulty||'EASY'):'')+(editKey==='forfeits'?select('ftype','Исполнители',['solo','duo','group','creative'],item?.type):'')+(editKey.startsWith('quiz')?'<label>Ответ '+(editKey==='quiz_exact'?'(варианты через /)':'')+'<input id="ans" value="'+esc(item?.acceptedAnswers?.join('/')??item?.answer)+'"></label><label>Пояснение<input id="why" value="'+esc(item?.explanation)+'"></label>':'')+(editKey==='quiz_estimation'?'<label>Единица<input id="unit" value="'+esc(item?.unit)+'"></label>':'')+btn('savecard','Сохранить','prime'))
}
function applyCustom(){db=structuredClone(original);for(const [k,rows] of Object.entries(custom))for(const item of rows){let i=db[k].findIndex(x=>x.id===item.id);if(i<0)db[k].push(item);else db[k][i]=item}}
async function saveCard(){
 let item={id:editId||crypto.randomUUID(),audience:val('aud'),[field(editKey)]:val('cardtext').trim()}
 if(!item[field(editKey)])throw Error('Введите текст.')
 if($('level'))item.difficulty=val('level')
 if($('ftype')){item.type=val('ftype');item.minParticipants={group:3,duo:2}[item.type]||1}
 if($('ans')){if(!val('ans').trim())throw Error('Укажите ответ.');item.explanation=val('why').trim();if(editKey==='quiz_exact')item.acceptedAnswers=val('ans').split('/').map(x=>x.trim()).filter(Boolean);else{item.answer=Number(val('ans').replace(',','.'));item.unit=val('unit');if(!Number.isFinite(item.answer))throw Error('Введите числовой ответ.')}}
 custom[editKey]=[...(custom[editKey]||[]).filter(x=>x.id!==item.id),item];await write({custom});applyCustom();editId=item.id;render()
}
async function handle(a){
 if(['games','history','settings','home'].includes(a)){view=a==='home'?'games':a;render();return}
 if(/^g[1-7]$/.test(a)){
   if(s)throw Error('Продолжите сохранённую партию или удалите её перед новой игрой.')
   game=Number(a.slice(1));setup=defaultSetup();view='setup';render();return
 }
 if(a==='abandon'){if(confirm('Удалить сохранённую партию?')){s=null;original=current;applyCustom();await save();render()}return}
 if(a==='resume'){view='play';held=true;render();return}
 if(a==='add'||a==='remove'){collect();let n=setup.players.length;if(a==='add'&&n<8)setup.players.push({name:'Игрок '+(n+1),avatar:avatars[n],team:n%2});if(a==='remove'&&n>2)setup.players.pop();configure();return}
 if(a==='start'){start();return}
 if(a==='editor'){view='editor';render();return}
 if(a==='find'){editSearch=val('search');editId='';render();return}
 if(a==='savecard'){await saveCard();return}
 if(view!=='play')return
 if(a==='pause'){pause();return}
 if(a==='unpause'){held=false;render();return}
 if(a==='finish'){
  let item=history.find(x=>x.id===s.id)||historyRow()
  let next=[item,...history.filter(x=>x.id!==item.id)].slice(0,20);await write({history:next,active:null});history=next;s=null;original=current;applyCustom();view='history';render();return
 }
 if(a==='music'){if(playing){stopBeat();playing=false}else if(settings.sound){startBeat(s.activeBeat);playing=true}render();return}
 if(deadline&&Date.now()>=deadline){deadline=0;s.remaining=0;E.timeout(s,db);save();render();return}
 const wordAction=(E.teamWords(s)&&['ok','skip','fault'].includes(a))||(s.cfg.duel&&s.phase==='play'&&(['ok','skip','fault','backcard','block'].includes(a)||a.startsWith('person')))
 if(wordAction&&deadline)s.remaining=Math.max(0,deadline-Date.now())
 else capture()
 if(a==='early'){if(confirm('Завершить партию сейчас?')){stopBeat();playing=false;s.phase='end'}}
 if(a==='reveal'){E.reveal(s,db);signal('draw')}
 if(a==='block')E.block(s,db)
 if(a==='perform'){s.phase='perform';s.rating={};const beat=s.cfg.duel?s.soloBeat:s.beat;s.activeBeat=beat==='Случайный'?E.shuffle(Object.keys(beats))[0]:beat;if(settings.sound){startBeat(s.activeBeat);playing=true}}
 if(a==='rapdone'){
  const n=num('lines'),r=num('rhymes'),v=s.sides[1-s.side].map(i=>num('vote'+i))
  if([n,r,...v].some(x=>!Number.isSafeInteger(x)||x<0)||[r,...v].some(x=>x>n))throw Error('Рифмы и каждая оценка должны быть целыми числами от 0 до числа исполненных строк.')
  stopBeat();playing=false;E.judgeRap(s,n,r,v)
 }
 if(a==='advance'){E.advance(s,db);if(s.phase==='end')signal('win')}
 if(a==='endturn')E.endTurn(s)
 if(a==='ok'||a==='skip'||a==='fault'){
  if((a==='ok'&&!s.cfg.team&&!s.cfg.duel&&s.game!==2)||(a==='fault'&&s.cfg.duel)||(a==='skip'&&s.game===2&&s.cast.length>1))s.pending=a
  else {E.actionCard(s,db,a);signal(a==='ok'?'ok':a==='fault'||s.game===2?'fault':'draw')}
 }
 if(a==='backcard')s.pending=null
 if(a.startsWith('person')){let k=s.pending;E.actionCard(s,db,k,Number(a.slice(6)));signal(k==='ok'?'ok':'fault')}
 if(a==='submit'||a==='blank'){
   let value=a==='blank'?'':s.draft.trim()
   if(s.qtype==='estimation'){if(value&&!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value)){render();throw Error('Введите число или нажмите «Без ответа».')}value=value===''?null:value.replace(',','.');if(value!==null&&!Number.isFinite(Number(value))){render();throw Error('Число слишком велико.')}}
   E.quizAnswer(s,db,value)
 }
 if(a==='manual'||a==='wrong')E.quizAnswer(s,db,s.draft,a==='manual')
 await save();render()
}
let busy=false,lastClick='',lastAt=0
root.addEventListener('click',async e=>{const b=e.target.closest('button[data-a]');if(!b||busy)return
 const a=b.dataset.a;if(a===lastClick&&performance.now()-lastAt<310)return
 lastClick=a;lastAt=performance.now();busy=true
 try{await handle(a)}catch(err){error(err)}finally{busy=false}})
root.addEventListener('change',e=>{
 const id=e.target.id
 if(view==='setup'&&e.target.closest('.difficulty'))updateStart()
 if(id==='soloBeat'&&s?.cfg.duel&&s.phase==='play'){s.soloBeat=val(id);save()}
 if(id==='team'||id==='random'){collect();configure()}
 if(id==='sound'||id==='vib'){settings[id]=e.target.checked;setPrefs(settings);if(settings[id])signal('ok')}
 if(id==='collection'){editKey=val(id);editId='';editSearch='';render()}
 if(id==='cardid'){editId=val(id);render()}
})
root.addEventListener('input',e=>{
 if(view!=='play'||!s)return
 if(e.target.id==='draft')s.draft=e.target.value
 else if(s.phase==='perform')s.rating[e.target.id]=e.target.value
 else return
 if(deadline)s.remaining=Math.max(0,deadline-Date.now())
 save()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
window.addEventListener('pagehide',()=>{if(s){capture();save()}stopBeat()})
async function init(){
 ;[s,history,custom,current]=await Promise.all([read('active'),read('history'),read('custom'),loadContent(2)])
 if(s)E.restoreWordTurn(s)
 history??=[];custom??={};original=s&&!s.contentRevision?await loadContent(1):current;applyCustom()
 window.Telegram?.WebApp?.ready();window.Telegram?.WebApp?.expand();render()
}
init().catch(error)
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
if(new URLSearchParams(location.hash.slice(1)).has('tgWebAppVersion')&&!window.Telegram?.WebApp){
 const sdk=document.createElement('script');sdk.src='https://telegram.org/js/telegram-web-app.js';sdk.async=true
 sdk.onload=()=>{window.Telegram?.WebApp?.ready();window.Telegram?.WebApp?.expand()}
 document.head.append(sdk)
}
