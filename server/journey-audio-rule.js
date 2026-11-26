import {fail} from './core.js';

export function hasAudioContext(text,place){
 if(typeof text==='string'&&text.trim())return true;
 if(!place||typeof place!=='object'||Array.isArray(place))return false;
 if(['name','label','address','region','country','province','city'].some(key=>typeof place[key]==='string'&&place[key].trim()))return true;
 return Number.isFinite(place.latitude)&&Number.isFinite(place.longitude)&&Math.abs(place.latitude)<=90&&Math.abs(place.longitude)<=180;
}
export function requireAudioContext({hasAudio,text,place}){
 if(hasAudio&&!hasAudioContext(text,place))fail(422,'AUDIO_CONTEXT_REQUIRED','声音记录需要位置或备注，至少填写一项；心情和留白不能替代备注。');
}
