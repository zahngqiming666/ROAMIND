import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const cache=new Map();
export function miniReplyRequire(path){
 const name=String(path).split('/').at(-1);
 if(!['assistant-display','assistant-reply'].includes(name))throw Error('Unexpected reply dependency: '+path);
 if(cache.has(name))return cache.get(name);
 const module={exports:{}};
 vm.runInNewContext(readFileSync(new URL('../miniprogram/utils/'+name+'.js',import.meta.url),'utf8'),{module,require:miniReplyRequire});
 cache.set(name,module.exports);return module.exports;
}
