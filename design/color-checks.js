// The same WCAG sRGB calculations run in the CLI and the internal browser tool.
// Reference: https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
export const THEMES=['dark','light'];
export const TONES=['success','progress','pending','warning','error','info','neutral'];
const minimums={normalText:4.5,largeText:3,nonText:3,minTouch:44};

export function rgb(hex){
 if(typeof hex!=='string'||!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex))throw new TypeError('颜色必须是无透明度的 #RGB 或 #RRGGBB：'+String(hex));
 const value=hex.length===4?[...hex.slice(1)].map(c=>c+c).join(''):hex.slice(1);
 return [0,2,4].map(i=>parseInt(value.slice(i,i+2),16)/255);
}
export function luminance(hex){
 const [r,g,b]=rgb(hex).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b;
}
export function contrastRatio(foreground,background){
 const a=luminance(foreground),b=luminance(background);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
export function meetsContrast(ratio,required){
 return Number.isFinite(ratio)&&Number.isFinite(required)&&required>0&&ratio>=required;
}
export function checkPair({id,group,label,foreground,background,required,theme='',tone='',palette=''}){
 const result={id,group,label,theme,tone,palette,foreground,background,required};
 try{const ratio=contrastRatio(foreground,background);return {...result,ratio,pass:meetsContrast(ratio,required)}}
 catch(error){return {...result,ratio:null,pass:false,error:error.message}}
}
export function auditColors(tokens,pageThemes){
 const checks=[],schema=[];
 const rule={...minimums};
 for(const [key,min]of Object.entries(minimums)){
  const actual=tokens?.rules?.[key],pass=Number.isFinite(actual)&&actual>=min;
  schema.push({id:'rules.'+key,label:key+' 的项目下限',required:min,actual:actual??null,pass});if(pass)rule[key]=actual;
 }
 const pair=(id,group,label,foreground,background,required,extra={})=>checks.push(checkPair({id,group,label,foreground,background,required,...extra}));
 for(const theme of THEMES){
  const t=tokens?.themes?.[theme]||{};
  for(const bg of ['bg','surface','raised']){
   for(const fg of ['ink','muted'])pair(`base.${theme}.${fg}.${bg}`,'base',`${fg==='ink'?'正文':'次要文字'} / ${bg}`,t[fg],t[bg],rule.normalText,{theme});
   pair(`base.${theme}.focus.${bg}`,'base','焦点环 / '+bg,t.focus,t[bg],rule.nonText,{theme});
   pair(`base.${theme}.controlLine.${bg}`,'base','控件边界 / '+bg,t.controlLine,t[bg],rule.nonText,{theme});
  }
  pair(`base.${theme}.actionInk.action`,'base','主按钮文字 / 按钮底色',t.actionInk,t.action,rule.normalText,{theme});
  for(const tone of TONES){
   const state=tokens?.tones?.[tone],p=state?.[theme]||{},name=state?.label||tone;
   schema.push({id:`tone.${theme}.${tone}.meaning`,label:name+' 同时提供文字、图标与含义',pass:['label','icon','meaning'].every(key=>typeof state?.[key]==='string'&&state[key].trim().length>0)});
   pair(`tone.${theme}.${tone}.text`,'tone',name+'：文字 / 状态底色',p.fg,p.bg,rule.normalText,{theme,tone});
   pair(`tone.${theme}.${tone}.border`,'tone',name+'：边界 / 状态底色',p.border,p.bg,rule.nonText,{theme,tone});
  }
 }
 const palettes=Object.entries(pageThemes||{});
 schema.push({id:'journal.palettes',label:'现有 9 份手账配色均纳入检查',actual:palettes.length,required:9,pass:palettes.length>=9});
 for(const [palette,p]of palettes)for(const key of ['ink','muted','accent'])pair(`journal.${palette}.${key}`,'journal',`${p.name||palette}：${{ink:'正文',muted:'次要文字',accent:'强调文字'}[key]} / 纸色`,p[key],p.paper,rule.normalText,{palette});
 const failures=[...schema,...checks].filter(c=>!c.pass),total=schema.length+checks.length;
 return {schemaVersion:1,tokenVersion:tokens?.version??null,method:'WCAG 2.2 relative luminance, opaque sRGB; thresholds use unrounded values',rules:rule,scope:{themes:THEMES,tones:TONES,journalPalettes:palettes.length},summary:{total,passed:total-failures.length,failed:failures.length},pass:failures.length===0,schema,checks,failures};
}
