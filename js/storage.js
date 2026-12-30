const open=new Promise((resolve,reject)=>{
  const req=indexedDB.open('hophopPARTY-R01',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('session')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
})
export async function read(key){
  const db=await open
  return new Promise((ok,fail)=>{const r=db.transaction('session').objectStore('session').get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})
}
export async function write(values){
  const db=await open
  return new Promise((ok,fail)=>{const tx=db.transaction('session','readwrite');const store=tx.objectStore('session')
    for(const [k,v] of Object.entries(values))store.put(v,k)
    tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)
  })
}
export const prefs=()=>JSON.parse(localStorage.getItem('hophopPARTY.settings')||'{}')
export const setPrefs=x=>localStorage.setItem('hophopPARTY.settings',JSON.stringify(x))
