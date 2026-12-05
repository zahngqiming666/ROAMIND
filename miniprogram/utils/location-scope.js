// Separate browsing locations. An explicit empty selection must not revive legacy state.
const keys={memory:'roamind:location:memory:v1',service:'roamind:location:service:v1'};
function key(scope){if(!Object.prototype.hasOwnProperty.call(keys,scope))throw Error('Unknown location scope');return keys[scope];}
function write(scope,label){const value=String(label??'').trim();wx.setStorageSync(key(scope),{version:1,label:value});return value;}
function read(scope){
 const saved=wx.getStorageSync(key(scope));
 if(saved&&saved.version===1&&typeof saved.label==='string')return saved.label;
 const legacy=wx.getStorageSync('roamind:home:city');
 return write(scope,typeof legacy==='string'?legacy:'');
}
module.exports={read,write};
