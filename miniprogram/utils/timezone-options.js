// Labels are presentation only; requests keep the original IANA timezone value.
const options=[
 {value:'Asia/Shanghai',label:'北京时间'},
 {value:'Asia/Hong_Kong',label:'香港时间'},
 {value:'Asia/Taipei',label:'台北时间'},
 {value:'Asia/Tokyo',label:'东京时间'},
 {value:'Asia/Seoul',label:'首尔时间'},
 {value:'Asia/Singapore',label:'新加坡时间'},
 {value:'Asia/Bangkok',label:'曼谷时间'},
 {value:'Europe/London',label:'伦敦时间'},
 {value:'Europe/Paris',label:'巴黎时间'},
 {value:'America/New_York',label:'纽约时间'},
 {value:'America/Los_Angeles',label:'洛杉矶时间'},
 {value:'Australia/Sydney',label:'悉尼时间'},
 {value:'Pacific/Auckland',label:'奥克兰时间'},
 {value:'UTC',label:'协调世界时'},
 {value:null,label:'其他时区'}
];
function fields(value){
 const timezone=String(value||'Asia/Shanghai'),index=options.findIndex(item=>item.value===timezone),custom=index<0;
 return {timezone,timezoneLabel:custom?'自定时区':options[index].label,timezoneIndex:custom?options.length-1:index,timezoneCustom:custom};
}
function choice(index,current){
 const n=Number(index);if(!Number.isInteger(n)||n<0||n>=options.length)return null;
 return options[n].value?fields(options[n].value):{...fields(current),timezoneLabel:'其他时区',timezoneIndex:n,timezoneCustom:true};
}
module.exports={options,fields,choice};
