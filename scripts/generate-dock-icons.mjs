import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {dockIcon,dockPaths} from '../web/dock-icons.js';
const require=createRequire(import.meta.url),sharp=require('sharp');
const output=new URL('../miniprogram/assets/dock/',import.meta.url);
mkdirSync(output,{recursive:true});
for(const name of Object.keys(dockPaths))for(const [variant,color] of Object.entries({'light':'#71716d','light-active':'#171717','dark':'#aaa9a5','dark-active':'#f5f5f3'})){
 await sharp(Buffer.from(dockIcon(name,96,color))).png().toFile(fileURLToPath(new URL(`${name}-${variant}.png`,output)));
}
console.log('Generated 16 dock images from the shared Web SVG paths.');
