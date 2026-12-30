export const beats={'OLD SCHOOL':[85,[0,7,10],[4,12],[0,2,4,6,8,10,12,14],46],'UNDERGROUND':[90,[0,3,9,14],[4,11,12],[1,3,5,7,9,11,13,15],39],'BOOM BAP':[95,[0,2,8,11],[4,12],[0,3,4,6,8,10,12,15],49],'TRAP':[140,[0,5,13],[8],[0,2,4,6,7,8,10,12,13,14,15],35],'MONARCHY':[75,[0,6,8,15],[4,12,14],[0,4,7,8,12,15],52]}
let ctx,loop
export function unlock(){ctx??=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume().catch(()=>{})}
function tone(t,hz,end,len,volume,type='sine'){
  const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+len)
  g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+len)
}
function noise(t,len,freq,vol){
  const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*len),ctx.sampleRate),a=b.getChannelData(0)
  for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*(1-i/a.length)**3
  const o=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.buffer=b;f.type='highpass';f.frequency.value=freq;g.gain.value=vol;o.connect(f).connect(g).connect(ctx.destination);o.start(t)
}
export function cue(event){if(!ctx)return;let h=({start:400,draw:560,ok:720,fault:160,tick:980,win:840})[event]||440;tone(ctx.currentTime,h,event==='fault'?70:h*1.35,.13,.09)}
export function stopBeat(){clearInterval(loop)}
export function startBeat(name){stopBeat();unlock();const [bpm,k,s,h,bass]=beats[name];let step=0,t=ctx.currentTime+.04
  const tick=()=>{while(t<ctx.currentTime+.12){let i=step%16
    if(k.includes(i)){tone(t,124,39,.16,.27);tone(t,bass*(step%32>=16?1.19:1),bass,.24,.13,'triangle')}
    if(s.includes(i))noise(t,.14,720,.28)
    if(h.includes(i))noise(t,.045,5400,.15)
    step++;t+=60/bpm/4}}
  tick();loop=setInterval(tick,35)
}
