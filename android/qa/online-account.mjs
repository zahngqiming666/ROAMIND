import {randomUUID} from 'node:crypto';
import {connect,sleep} from './device-cdp.mjs';
const base='http://127.0.0.1:39591',username='folio'+randomUUID().slice(0,8),password=randomUUID();
const res=await fetch(base+'/api/v1/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password})});if(!res.ok)throw Error('test registration '+res.status);
const q=await connect();
try{await q.tap('[data-client-account]');await q.evaluate('(()=>{const f=document.querySelector(".client-form");Object.assign(f.elements.base,{value:'+JSON.stringify(base)+'});f.elements.email.value='+JSON.stringify(username)+';f.elements.password.value='+JSON.stringify(password)+';return f.checkValidity()})()');await q.tap('.client-form [type=submit]');await sleep(1900); }finally{q.close()}
const w=await connect();
try{console.log('Profile:',await w.evaluate('({signed:JSON.parse(AndroidClient.profile()).signed,demo:Client.demo,moments:store.moments.length,books:JourneyBooks.list().length,active:document.body.dataset.screen})'));
 console.log('Home',await w.evaluate('main.innerText.slice(0,140)'));
 await w.tap('#ltTabs :is([data-view=books],[data-rm-scope=book])');console.log('Shelf',await w.evaluate('main.innerText.slice(0,120)'));console.log('Errors',w.errors);
}finally{w.close()}
