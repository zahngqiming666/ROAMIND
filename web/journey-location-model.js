// Pure administrative identity only. No networking, distance or inferred borders.
const clean=value=>typeof value==='string'?value.trim().slice(0,300):'';
const sameText=(a,b)=>a.normalize('NFKC').toLocaleLowerCase()===b.normalize('NFKC').toLocaleLowerCase();
export function normalizeAdministrativePlace(place){
 if(!place||typeof place!=='object'||Array.isArray(place))return null;
 const result={};
 for(const key of ['name','label','address','country','country_code','region','province','province_code','city','city_code','source']){const value=clean(place[key]);if(value)result[key]=key.endsWith('_code')?value.toUpperCase():value;}
 if(typeof place.latitude==='number'&&Number.isFinite(place.latitude)&&Math.abs(place.latitude)<=90&&typeof place.longitude==='number'&&Number.isFinite(place.longitude)&&Math.abs(place.longitude)<=180){result.latitude=place.latitude;result.longitude=place.longitude;}
 return Object.keys(result).length?result:null;
}
export function hasAdministrativePlace(place){
 const p=normalizeAdministrativePlace(place);return !!p&&['province','province_code','city','city_code'].some(key=>!!p[key]);
}
export function localityFromProvider(payload,coords){
 if(!payload||payload.lookupSource!=='reverseGeocoding')return null;
 const coordinates=normalizeAdministrativePlace(coords);
 if(!coordinates||coordinates.latitude===undefined)return null;
 const place={latitude:coordinates.latitude,longitude:coordinates.longitude,source:'bigdatacloud',country:clean(payload.countryName),country_code:clean(payload.countryCode).toUpperCase(),province:clean(payload.principalSubdivision),province_code:clean(payload.principalSubdivisionCode),city:clean(payload.city)};
 // China supplies explicit six digit administrative codes. A district is not
 // a city: only a prefecture xxYY00 (YY != 00) can replace the provider city.
 if(place.country_code==='CN'){
  const administrative=Array.isArray(payload.localityInfo?.administrative)?payload.localityInfo.administrative:[];
  const code=row=>clean(row?.chinaAdminCode);
  const province=administrative.find(row=>/^\d{2}0000$/.test(code(row)));
  const prefecture=administrative.find(row=>/^\d{2}(?!00)\d{2}00$/.test(code(row)));
  if(province){place.province=clean(province.name)||place.province;place.province_code=code(province);}
  // Direct-administered municipalities are province-level city identities.
  if(province&&/^(11|12|31|50)0000$/.test(code(province))){place.city=clean(province.name);place.city_code=code(province);}
  else if(prefecture){place.city=clean(prefecture.name);place.city_code=code(prefecture);}
 }
 const result=normalizeAdministrativePlace(place);return hasAdministrativePlace(result)?result:null;
}
function identity(a,b,name){
 const code=name+'_code';
 // ISO subdivision and China administrative codes are different namespaces.
 // An API adding a richer code later must not turn the same province into a move.
 const family=value=>/^\d+$/.test(value)?'numeric':/^[A-Z]{2}-/.test(value)?'iso':'other';
 if(a[code]&&b[code]&&family(a[code])===family(b[code]))return sameText(a[code],b[code]);
 if(a[name]&&b[name])return sameText(a[name],b[name]);
 return null;
}
function label(p){return [p?.province,p?.city].filter((value,index,all)=>value&&all.indexOf(value)===index).join(' · ')||p?.country||p?.province_code||p?.city_code||p?.country_code||'';}
export function compareLocations(previous,current){
 const a=normalizeAdministrativePlace(previous),b=normalizeAdministrativePlace(current),base={changed:false,comparable:false,level:null,previous_label:label(a),current_label:label(b)};
 if(!a||!b)return base;
 for(const level of ['country','province','city']){
  const equal=identity(a,b,level);
  if(equal===false)return {...base,changed:true,comparable:true,level};
  if(level==='city'&&equal===true)return {...base,comparable:true,level};
 }
 // Same province is not evidence of the same city when either city is unknown.
 return base;
}
