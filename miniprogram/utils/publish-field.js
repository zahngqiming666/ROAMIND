const api=require('./api');
const archive=require('./journey-offline');
const mediaStore=require('./journey-media');
const fields=require('./field-books');
const library=require('./edition-library');
const sha256=require('./sha256');
const pending=new Map();
const hash=value=>sha256(Uint8Array.from(encodeURIComponent(value).split('').map(c=>c.charCodeAt(0))));
const pageId=(bookId,id)=>'folio-'+hash(bookId+'|'+id).slice(0,32);
const consent=title=>new Promise(resolve=>wx.showModal({title:'准备分享手账',content:'将「'+title+'」的排版文字和页内媒体上传至自己的私人旅程。下一步选择给朋友看的片刻和允许复制的行程。',confirmText:'继续',success:r=>resolve(r.confirm),fail:()=>resolve(false)}));
async function prepareBook(book,owner) {
  if(!getApp().globalData.token||!getApp().globalData.apiBase)throw Error('请先连接自己的账号。手账仍保存在本机。');
  const guard=()=>{if(library.scope()!==owner)throw Error('账号已切换，请重新打开书架');};
  if(!await consent(book.title))throw Error('已取消分享');
  guard();const me=await api.request('/me','GET',undefined,true,false);guard();
  if(me.customer?.id!==owner)throw Error('请重新连接当前账号');
  const media=mediaStore({api,getOwner:library.scope}),queue=archive({api,getOwner:library.scope,media:()=>media});
  try{
    let j=queue.items('journey').find(x=>[x.id,x.local_id,x.server_id].includes(book.id));
    if(!j){
      if(!fields.list().some(x=>x.id===book.id))throw Error('当前设备没有可发布的这本手账');
      queue.enqueue('journey',{title:book.title,destination:(book.places||[]).join('、'),start_date:book.date||null,timezone:'Asia/Shanghai',color:'paper'},{localId:book.id});
    }
    const journey=j?.local_id||book.id, ids=new Set([journey]);
    const existing=queue.items('moment');
    for(const page of book.pages||[]){
      guard();const id=pageId(book.id,page.id);ids.add(id);
      const prior=existing.find(x=>x.local_id===id);
      const paths=[page.clip||page.photo,page.ink,page.audio].filter(Boolean);
      const text=[page.title,page.text,page.sticker,...(page.stickers||[]).filter(s=>Object.hasOwn(require('./journal-design').widgets,s.type)).map(s=>require('./journal-design').caption(s))].filter(Boolean).join('\n');
      if(!text&&!paths.length)continue;
      const signature=hash(JSON.stringify([text,paths]));
      const op='folio-'+hash([signature,id,prior?.version||0].join('|')).slice(0,40);
      const pendingJob=queue.status().jobs.find(x=>x.localId===id);
      const stampsKey='youxin:field-publish:v1:'+owner;
      let stamps=wx.getStorageSync(stampsKey)||{};
      if(prior&&stamps[id]===signature)continue;
      if(pendingJob?.status==='conflict')throw Error('这个书页有同步冲突，请在回忆中先处理');
      const mediaLocalIds=[];
      for(const path of paths){
        let desc=media.items().find(x=>x.path===path);
        if(!desc)desc=await media.addFile({path});
        mediaLocalIds.push(desc.localId);
      }
      guard();
      queue.enqueue('moment',{text,media_ids:[],visibility:'private',time_precision:book.date?'day':'unknown',local_date:book.date||null,timezone:'Asia/Shanghai',...(prior?.version?{version:prior.version}:{})},
        {localId:id,opId:op,journeyRef:journey,mediaLocalIds});
      stamps=wx.getStorageSync(stampsKey)||{};stamps[id]=signature;wx.setStorageSync(stampsKey,stamps);
    }
    const status=await queue.sync(ids);guard();
    const incomplete=status.jobs.find(x=>ids.has(x.localId));
    if(incomplete||status.error)throw Error(incomplete?.error||status.error||'所选书页尚未同步，请稍后继续');
    j=queue.items('journey').find(x=>x.local_id===journey||x.id===journey);
    if(!j?.server_id)throw Error('手账尚未同步，请重试');
    return j.server_id;
  }finally{queue.dispose();media.dispose();}
}
function prepare(book){
  const owner=library.scope(),key=owner+':'+book.id;
  if(!pending.has(key))pending.set(key,prepareBook(book,owner).finally(()=>pending.delete(key)));
  return pending.get(key);
}
module.exports={prepare,pageId};
