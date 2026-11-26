import {readFileSync,writeFileSync} from 'node:fs';
const css=readFileSync(new URL('../public/journey-share.css',import.meta.url),'utf8');
writeFileSync(new URL('../server/journey-share-theme.js',import.meta.url),'// Generated from public/journey-share.css by scripts/sync-share-theme.mjs.\nexport const shareStyles='+JSON.stringify(css)+';\n');
