import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {publicAssetRevision,revisionShellAssets} from '../scripts/public-shell-revisions.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));

test('styles and appearance boot bypass a legacy worker cache with content revisions',()=>{
 const html='<link href="/profile-travel.css"><script src="/appearance-boot.js"></script><script src="/client.js"></script>';
 const revised=revisionShellAssets(html,()=> 'new bytes');
 assert.ok(revised.includes(`href="${publicAssetRevision('/profile-travel.css','new bytes')}"`));
 assert.ok(revised.includes(`src="${publicAssetRevision('/appearance-boot.js','new bytes')}"`));
 assert.ok(revised.includes('src="/client.js"'));
 assert.equal(revisionShellAssets(revised,()=> 'new bytes'),revised);
 assert.notEqual(revisionShellAssets(revised,()=> 'changed bytes'),revised);
});

test('every authored shell style has its own revision and external URLs are untouched',()=>{
 const source=readFileSync(path.join(root,'web/index.html'),'utf8');
 const html=revisionShellAssets(source,url=>readFileSync(path.join(root,'public',url)));
 const links=[...html.matchAll(/href="([^\"]+\.css[^\"]*)"/g)].map(match=>match[1]);
 assert.ok(links.length>20);
 assert.ok(links.every(link=>/\?v=[a-f0-9]{20}$/.test(link)));
 const remote='<link href="https://example.test/other.css">';
 assert.equal(revisionShellAssets(remote,()=>assert.fail('must not read remote')),remote);
});
