// The journal stores WGS84. WeChat's map viewer takes GCJ-02.
function forMap(latitude,longitude){
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
 if(longitude<72.004||longitude>137.8347||latitude<0.8293||latitude>55.8271)return {latitude,longitude};
 const pi=Math.PI,x=longitude-105,y=latitude-35,s=Math.sin;
 const wave=(v,a,b,c,d)=>(a*s(b*v*pi)+c*s(d*v*pi))*2/3;
 const both=wave(x,20,6,20,2);
 const lat=-100+2*x+3*y+.2*y*y+.1*x*y+.2*Math.sqrt(Math.abs(x))+both+wave(y,20,1,40,1/3)+wave(y,160,1/12,320,1/30);
 const lng=300+x+2*y+.1*x*x+.1*x*y+.1*Math.sqrt(Math.abs(x))+both+wave(x,20,1,40,1/3)+wave(x,150,1/12,300,1/30);
 const rad=latitude*pi/180,e=.006693421622965943,m=1-e*s(rad)**2,r=6378245;
 return {latitude:latitude+180*lat*m**1.5/(r*(1-e)*pi),longitude:longitude+180*lng*Math.sqrt(m)/(r*Math.cos(rad)*pi)};
}
const bookMap={
 selectMapPin(e){
  const id=e.currentTarget.dataset.id,p=this.data.placeSketch?.points?.find(x=>x.id===id);
  if(p)this.setData({mapSelected:id});
 },
 showMapPin(e){
  const p=this.data.placeSketch?.points?.find(x=>x.id===e.currentTarget.dataset.id);
  if(!p)return;
  const point=forMap(p.latitude,p.longitude);if(!point)return;
  wx.openLocation({...point,name:p.label,scale:15,fail:err=>{if(!/cancel/i.test(err.errMsg||''))wx.showToast({title:'地图暂时无法打开',icon:'none'})}});
 }
};
module.exports={bookMap,forMap};
