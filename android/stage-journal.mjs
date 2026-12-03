import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../mobile-review/',import.meta.url));
export async function stageJournal(dir) {
    const book = JSON.parse(await readFile(path.join(root,'demo-share.json'),'utf8'));
    const dest = path.join(dir,'journal');
    await mkdir(dest,{recursive:true});
    async function material(data, name) {
        const match = /^data:(image\/jpeg|image\/png|video\/mp4|audio\/wav);base64,(.+)$/.exec(data);
        if (!match) throw Error('Unsupported journal asset '+name);
        const ext = {'image/jpeg':'jpg','image/png':'png','video/mp4':'mp4','audio/wav':'wav'}[match[1]];
        const filename = name+'.'+ext;
        await writeFile(path.join(dest,filename),Buffer.from(match[2],'base64'));
        return 'asset:journal/'+filename;
    }
    book.cover = await material(book.cover,'cover');
    for (const [i,page] of book.pages.entries()) {
        page.image = await material(page.image,'page-'+i);
        if (page.audio) page.audio = await material(page.audio,'audio-'+i);
        if (page.motion) {
            page.motion.src = await material(page.motion.src,'clip-'+i);
            page.motion.overlay = await material(page.motion.overlay,'overlay-'+i);
        }
    }
    await cp(path.join(root,'art/demo-erhai-film-first.webp'),path.join(dest,'shore.webp'));
    await cp(path.join(root,'art/旅行影像来源.html'),path.join(dest,'credits.html'));
    await writeFile(path.join(dest,'edition.json'),JSON.stringify(book));
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) await stageJournal(process.argv[2]);
