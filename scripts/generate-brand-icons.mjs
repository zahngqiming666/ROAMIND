import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';

// Deterministic vector sources. Raster files are platform exports of these vectors.
// Usage: node scripts/generate-brand-icons.mjs [--vectors-only]
// Raster exports use sharp; ROAMIND_SHARP may point to an installed sharp package.
const root=fileURLToPath(new URL('../',import.meta.url));
const read=rel=>readFile(path.join(root,rel),'utf8');
const spec=JSON.parse(await read('design/brand-icons.json'));
const letters=JSON.parse(await read('design/brand-lettering.json'));
const p=spec.palette;
const heart=spec.markPath.split(' M263.5,742')[0];
const trail='M289 766 C382 782 479 780 561 754';
const svg=(body,view='0 0 108 108')=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" fill="none">${body}</svg>`;
const defs=`<defs><linearGradient id="jade" x1="15" y1="3" x2="89" y2="106" gradientUnits="userSpaceOnUse"><stop stop-color="${p.forestLight}"/><stop offset=".48" stop-color="${p.forest}"/><stop offset="1" stop-color="${p.forestDeep}"/></linearGradient><linearGradient id="rim" x1="13" y1="5" x2="98" y2="108" gradientUnits="userSpaceOnUse"><stop stop-color="#D8D7B4" stop-opacity=".82"/><stop offset=".46" stop-color="${p.brass}" stop-opacity=".3"/><stop offset="1" stop-color="#70806A" stop-opacity=".48"/></linearGradient><linearGradient id="ivory" x1="250" y1="210" x2="710" y2="700" gradientUnits="userSpaceOnUse"><stop stop-color="#FFF9EA"/><stop offset="1" stop-color="#D9D6B5"/></linearGradient><linearGradient id="glaze" x1="20" y1="5" x2="63" y2="60" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFFFF" stop-opacity=".12"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient></defs>`;
function mark(fill=p.paper,accent=p.copper,transform='translate(3.3 2.8) scale(.1)'){
 return `<g transform="${transform}"><path fill="${fill}" fill-rule="evenodd" d="${heart}"/><path d="${trail}" stroke="${accent}" stroke-width="46" stroke-linecap="round"/><circle cx="626" cy="758" r="23" fill="${accent}"/></g>`;
}
function tileBase(){return `${defs}<rect x="2" y="2" width="104" height="104" rx="28" fill="url(#jade)"/><rect x="3" y="3" width="102" height="102" rx="27" stroke="url(#rim)" stroke-width="1.5"/><path d="M11 39V29C11 19 19 11 29 11H77C57 13 29 30 11 58Z" fill="url(#glaze)"/><path d="M18 87C35 98 72 101 91 84" stroke="#071B12" stroke-opacity=".38" stroke-width="2" stroke-linecap="round"/>`;}
function brandTile(){return svg(tileBase()+`<circle cx="54" cy="53" r="35" stroke="${p.brass}" stroke-opacity=".15"/>`+mark('#091E14','#091E14','translate(3.3 4.6) scale(.1)')+mark('url(#ivory)',p.copper));}
function textPaths(text,x,baseline,size,fill,tracking=0){
 let cursor=x;const scale=size/letters.unitsPerEm;
 return [...text].map(char=>{const g=letters.glyphs[char];if(!g)throw Error('Missing lettering '+char);const result=`<path fill="${fill}" d="${g.path}" transform="translate(${cursor.toFixed(4)} ${baseline}) scale(${scale} ${-scale})"/>`;cursor+=g.advance*scale+tracking;return result;}).join('');
}
function lockup(light=false){
 const ink=light?p.ink:p.paper,sub=light?'#687767':'#D4C7A6';
 const body=`<g transform="translate(0 4) scale(.76)">${brandTile().replace(/^<svg[^>]+>|<\/svg>$/g,'')}</g>`+
  textPaths('游心',93,53,44,ink,5)+textPaths('ROAMIND',95,76,12,sub,2.25);
 return svg(body,'0 0 204 92');
}
function aiTile(){
 const compass='<path d="M53 18C55 30 59 35 71 38C59 41 55 47 53 58C50 47 46 41 34 38C46 35 50 30 53 18Z" fill="#F8F0D9"/><path d="M53 18L53 38L71 38C59 35 55 30 53 18Z" fill="#C8BE92"/>';
 const small='<path d="M81 18L83 24L89 26L83 28L81 34L79 28L73 26L79 24Z" fill="#D4AC77"/>';
 const orbit='<path d="M26 53C18 39 26 23 39 19M66 55C74 52 79 47 82 40" stroke="#C9AE7B" stroke-opacity=".65" stroke-width="2" stroke-linecap="round"/>';
 return svg(tileBase()+orbit+compass+small+textPaths('AI',35,86,27,p.paper,3));
}
const mono=svg(mark('currentColor','currentColor'),'17 15 73 77');
const plain=svg(mark(p.copper,p.copper),'17 15 73 77');
const ai=aiTile(),app=brandTile();
const outputs={
 'public/brand/roamind-mark.svg':plain,
 'public/brand/roamind-mark-mono.svg':mono,
 'public/brand/roamind-app-icon.svg':app,
 'public/brand/youxin-ai.svg':ai,
 'public/brand/roamind-lockup.svg':lockup(),
 'public/brand/roamind-lockup-light.svg':lockup(true),
 'public/brand/roamind-wordmark.svg':svg(textPaths('游心',2,48,48,p.ink,4),'0 0 104 58'),
 'public/brand/roamind-wordmark-red.svg':svg(textPaths('游心',2,48,48,p.copper,4),'0 0 104 58'),
 'public/favicon.svg':app,
 'mobile-review/art/youxin-ai.svg':ai,
 'mobile-review/art/roamind-app-icon.svg':app,
 'mobile-review/art/roamind-mark-mono.svg':mono
};
for(const [rel,content]of Object.entries(outputs)){await mkdir(path.dirname(path.join(root,rel)),{recursive:true});await writeFile(path.join(root,rel),content+'\n');}
const nativePaths=`<path android:fillColor="@color/launcher_ivory" android:fillType="evenOdd" android:pathData="${heart}"/><path android:fillColor="#00000000" android:strokeColor="@color/launcher_copper" android:strokeWidth="46" android:strokeLineCap="round" android:pathData="${trail}"/><path android:fillColor="@color/launcher_copper" android:pathData="M649,758 A23,23 0,1 1,603,758 A23,23 0,1 1,649,758Z"/>`;
const nativeMono=`<path android:fillColor="#FFFFFFFF" android:fillType="evenOdd" android:pathData="${heart}"/><path android:fillColor="#00000000" android:strokeColor="#FFFFFFFF" android:strokeWidth="46" android:strokeLineCap="round" android:pathData="${trail}"/><path android:fillColor="#FFFFFFFF" android:pathData="M649,758 A23,23 0,1 1,603,758 A23,23 0,1 1,649,758Z"/>`;
for(const [name,paths]of [['launcher_mark',nativePaths],['launcher_monochrome',nativeMono]])await writeFile(path.join(root,'android/app/src/main/res/drawable/'+name+'.xml'),`<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108"><group android:translateX="3.3" android:translateY="2.8" android:scaleX="0.1" android:scaleY="0.1">${paths}</group></vector>\n`);
await writeFile(path.join(root,'android/app/src/main/res/drawable/launcher_background.xml'),`<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle"><gradient android:angle="315" android:startColor="${p.forestLight}" android:centerColor="${p.forest}" android:endColor="${p.forestDeep}"/></shape>\n`);
await writeFile(path.join(root,'android/app/src/main/res/values/launcher_colors.xml'),`<resources><color name="launcher_green">${p.forest}</color><color name="launcher_ivory">${p.paper}</color><color name="launcher_copper">${p.copper}</color></resources>\n`);
for(const level of ['26','33'])await writeFile(path.join(root,'android/app/src/main/res/mipmap-anydpi-v'+level+'/roamind_launcher.xml'),`<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@drawable/launcher_background"/><foreground android:drawable="@drawable/launcher_mark"/>${level==='33'?'<monochrome android:drawable="@drawable/launcher_monochrome"/>':''}</adaptive-icon>\n`);
if(!process.argv.includes('--vectors-only')){
 const require=createRequire(import.meta.url),sharp=require(process.env.ROAMIND_SHARP||'sharp');
 const targets=[
  ['mobile-review/art/brand.webp',lockup(),408,184,'webp'],
  ['mobile-review/art/brand-map.webp',lockup(true),408,184,'webp'],
  ['mobile-review/art/brand-mark.webp',app,216,216,'webp'],
  ['mobile-review/art/ai.webp',ai,216,216,'webp'],
  ['miniprogram/assets/journal-assistant.png',ai,216,216,'png'],
  ['miniprogram/assets/roamind-mark.png',plain,192,203,'png'],
  ['miniprogram/assets/roamind-wordmark.png',outputs['public/brand/roamind-wordmark.svg'],312,174,'png'],
  ['miniprogram/components/edition-home/brand.jpg',lockup(),408,184,'jpeg'],
  ['miniprogram/market/art/brand.jpg',lockup(),408,184,'jpeg']
 ];
 for(const [rel,vector,width,height,type]of targets){let canvas=sharp(Buffer.from(vector)).resize(width,height);if(type==='jpeg')canvas=canvas.flatten({background:'#14251E'});await canvas.toFormat(type,type==='webp'?{lossless:true}:type==='jpeg'?{quality:96,chromaSubsampling:'4:4:4'}:{}).toFile(path.join(root,rel));}
}
console.log('Generated unified 游心 and AI vector assets, adaptive icons'+(process.argv.includes('--vectors-only')?'':', and platform raster exports')+'.');
