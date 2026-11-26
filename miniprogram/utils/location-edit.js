// Keep administrative edits consistent with device-derived coordinates and labels.
const automaticSource=source=>['bigdatacloud','device','geolocation','gps'].includes(source);
function administrativeEdit(form,field,value){
 if(!['province','city'].includes(field)||String(form[field]||'')===String(value||''))return {patch:{},note:''};
 const automatic=automaticSource(form.placeSource),patch={province_code:'',city_code:''},next={...form,[field]:value};
 if(field==='province'){patch.city='';next.city=''}
 const name=String(form.placeName||'').trim(),autoName=!form.placeNameManual&&(form.placeNameAuto||!name||['当前位置',form.city,form.province].filter(Boolean).includes(name));
 if(automatic){patch.latitude='';patch.longitude='';patch.placeSource='manual'}
 if(autoName){patch.placeName=next.city||next.province||'';patch.placeNameAuto=true}
 const notes=[];if(automatic)notes.push('已清除原来的自动定位坐标');if(name&&!autoName)notes.push('具体地点已保留，请核对它与新省市是否一致');if(!automatic&&form.latitude!==''&&form.latitude!=null&&form.longitude!==''&&form.longitude!=null)notes.push('手动坐标已保留，请核对它与新省市是否一致');
 return {patch,note:notes.join('。')};
}
module.exports={administrativeEdit,automaticSource};
