const preference='roamind.ui.railHidden';

function sync(){
  const railHidden=wx.getStorageSync(preference)===true;
  if(this.data.railHidden!==railHidden)this.setData({railHidden});
}
function setHidden(page,railHidden){
  page.setData({railHidden});
  wx.setStorageSync(preference,railHidden);
}
function toggleRail(){setHidden(this,!this.data.railHidden);}
function railStart(e){
  const touch=e.touches[0];
  this.railOrigin=e.touches.length===1?{x:touch.clientX,y:touch.clientY}:null;
}
function railFinish(e){
  const start=this.railOrigin,touch=e.changedTouches[0];
  this.railOrigin=null;
  if(!start||!touch)return false;
  const dx=start.x-touch.clientX,dy=touch.clientY-start.y;
  if(dx<=28||dx<=1.6*Math.abs(dy))return false;
  setHidden(this,true);
  return true;
}
function header(){
  const info=wx.getWindowInfo?.()||{},menu=wx.getMenuButtonBoundingClientRect?.();
  return {top:info.statusBarHeight??24,right:menu?.width&&info.windowWidth?Math.max(0,info.windowWidth-menu.left+5):96};
}
module.exports={sync,toggleRail,railStart,railFinish,header};
