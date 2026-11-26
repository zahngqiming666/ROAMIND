const modes=['system','light','dark'];
const normalize=value=>modes.includes(value)?value:'system';
export function createAppearanceController({root,storage,media,eventTarget,document:doc}){
 let preference='system',started=false;
 try{preference=normalize(storage?.getItem('yx-appearance'));}catch{}
 function apply(){
  const resolved=preference==='system'?(media?.matches?'dark':'light'):preference;
  root.dataset.appearance=resolved;root.dataset.appearancePreference=preference;
  doc?.querySelector('meta[name="theme-color"]')?.setAttribute('content',resolved==='dark'?'#080808':'#ffffff');
  for(const button of doc?.querySelectorAll('[data-appearance-choice]')||[])button.setAttribute('aria-pressed',String(button.dataset.appearanceChoice===preference));
  return resolved;
 }
 const onMedia=()=>{if(preference==='system')apply();};
 const onStorage=event=>{if(event.key==='yx-appearance'||event.key===null){preference=normalize(event.newValue);apply();}};
 return {
  get preference(){return preference;},
  start(){if(!started){media?.addEventListener?.('change',onMedia);eventTarget?.addEventListener?.('storage',onStorage);started=true;}apply();},
  setPreference(value){if(!modes.includes(value))throw new Error('Invalid appearance');preference=value;let saved=true;try{storage?.setItem('yx-appearance',value);if(!storage)saved=false;}catch{saved=false;}apply();return saved;},
  dispose(){media?.removeEventListener?.('change',onMedia);eventTarget?.removeEventListener?.('storage',onStorage);started=false;}
 };
}
let controller;
export function installAppearance(){
 if(controller||!globalThis.document)return controller;
 let storage;try{storage=globalThis.localStorage;}catch{}
 controller=createAppearanceController({root:document.documentElement,storage,media:globalThis.matchMedia?.('(prefers-color-scheme: dark)'),eventTarget:globalThis.window,document});
 controller.start();return controller;
}
export const getAppearancePreference=()=>installAppearance()?.preference||'system';
export function setAppearance(value){return installAppearance()?.setPreference(value);}
export function appearanceChoicesMarkup(){
 const current=getAppearancePreference();
 return '<fieldset class="yx-appearance"><legend>外观</legend><div class="yx-appearance-options">'+[['system','跟随系统'],['light','浅色'],['dark','深色']].map(([value,label])=>'<button type="button" data-action="pt-appearance" data-appearance-choice="'+value+'" aria-pressed="'+(current===value)+'">'+label+'</button>').join('')+'</div></fieldset>';
}
