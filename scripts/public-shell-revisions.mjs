import {createHash} from 'node:crypto';

// Revisioned URLs also bypass older cache-first workers during an upgrade.
export function publicAssetRevision(url,content){
 return `${url}?v=${createHash('sha256').update(content).digest('hex').slice(0,20)}`;
}
export function revisionShellAssets(html,readAsset){
 return html.replace(/\b(href|src)="(\/(?:[^"?]+\.css|appearance-boot\.js))(?:\?v=[a-f0-9]+)?"/g,(_match,attribute,url)=>
  `${attribute}="${publicAssetRevision(url,readAsset(url))}"`);
}
