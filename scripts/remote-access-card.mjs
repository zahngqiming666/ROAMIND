import {deflateSync} from 'node:zlib';
import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import qrcode from '../public/vendor/qrcode.mjs';

const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function chunk(type,data){const bytes=Buffer.concat([Buffer.from(type),data]);let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);bytes.copy(out,4);out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4);return out;}
export function qrPng(text){
 const qr=qrcode(0,'M');qr.addData(text);qr.make();const cells=qr.getModuleCount(),scale=8,border=4,size=(cells+border*2)*scale;
 const pixels=Buffer.alloc((size+1)*size,255);
 for(let y=0;y<size;y++){pixels[y*(size+1)]=0;for(let x=0;x<size;x++){const row=Math.floor(y/scale)-border,col=Math.floor(x/scale)-border;if(row>=0&&row<cells&&col>=0&&col<cells&&qr.isDark(row,col))pixels[y*(size+1)+x+1]=0;}}
 const header=Buffer.alloc(13);header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
export async function writeConnectionCard(directory,url){
 await mkdir(directory,{recursive:true});const png=qrPng(url),safe=escape(url);
 await writeFile(path.join(directory,'手机扫码连接.png'),png);
 await writeFile(path.join(directory,'一键打开游心.url'),'[InternetShortcut]\r\nURL='+url+'\r\n');
 await writeFile(path.join(directory,'访问地址.txt'),url+'\r\n\r\n电脑和连接程序需要保持运行。重新启动连接后，请使用此目录更新后的链接与二维码。\r\n链接包含本次访问凭证，仅可浏览独立示例内容，不连接本机个人档案，记录、上传、修改和下单已关闭。\r\n');
 await writeFile(path.join(directory,'打开远程连接.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>游心 · 远程连接</title><style>*{box-sizing:border-box}html{color-scheme:light dark}body{margin:0;background:#f5f4ef;color:#202520;font:15px/1.7 system-ui,-apple-system,sans-serif}main{width:min(520px,calc(100% - 32px));margin:8vh auto;padding:32px;background:#fff;border-radius:32px}h1{margin:0;font-size:30px;font-weight:500}p{color:#757a73}img{display:block;width:min(100%,300px);height:auto;margin:24px auto;border-radius:12px}.open{display:block;padding:15px 24px;border-radius:32px;background:#243b32;color:white;text-align:center;text-decoration:none;font-size:17px}.url{display:block;margin:20px 0;overflow-wrap:anywhere;color:inherit;font-size:12px}.note{font-size:12px;margin-top:24px}@media(prefers-color-scheme:dark){body{background:#080908;color:#f4f5ef}main{background:#171a17}.open{background:#e3ebd4;color:#203021}p{color:#a9afa3}}</style><main><h1>游心，在手边。</h1><p>手机扫码，体验当前源码的独立演示。</p><img alt="游心远程连接二维码" src="data:image/png;base64,${png.toString('base64')}"><a class="open" href="${safe}" rel="noreferrer">打开游心 ↗</a><a class="url" href="${safe}" rel="noreferrer">${safe}</a><p class="note">此链接连接当前源码的独立演示环境。电脑和连接程序需保持运行，重新连接后地址会更新。<br>内容为示例，与本机个人档案隔离；记录、上传、修改和下单已关闭。</p></main></html>`);
}
