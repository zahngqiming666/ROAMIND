import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {qrPng} from './remote-access-card.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const directory=path.join(root,'远程连接');
const url='https://panicky-wallaby-d6f786j7496ab30a-1258823183.tcloudbaseapp.com/#home';
let deployed;try{deployed=JSON.parse(await readFile(path.join(root,'work/tencent-upgrade/deployed.json'),'utf8'));}catch{}
const current=deployed?.mode==='read-only-demo'&&/^youxin-\d{8}T\d{6}Z$/.test(deployed?.release||'');
const status=current?`当前界面版本已同步腾讯云：${deployed.release}。这是独立示例数据的只读预览；真实账号、云端保存、预约与付款后端尚未部署。`:'当前云端仍为旧版在线界面测试预览，最新本地 UI 和功能尚未同步发布；本文件不代表新版已上线。';
const png=qrPng(url);
await mkdir(directory,{recursive:true});
await writeFile(path.join(directory,'手机扫码连接.png'),png);
await writeFile(path.join(directory,'一键打开游心.url'),'[InternetShortcut]\r\nURL='+url+'\r\n');
await writeFile(path.join(directory,'访问地址.txt'),url+'\r\n\r\n腾讯云 CloudBase 原有托管入口。无需启动本机临时通道。\r\n'+status+'\r\n如出现腾讯云测试域名提示，请按页面提示继续访问。\r\n');
await writeFile(path.join(directory,'连接状态.txt'),'腾讯云托管入口可用。原临时 Cloudflare 通道已停止。\r\n'+status+'\r\n');
await writeFile(path.join(directory,'打开远程连接.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>游心 · 腾讯云访问</title><style>*{box-sizing:border-box}html{color-scheme:light dark}body{margin:0;background:#f5f4ef;color:#202520;font:15px/1.7 system-ui,-apple-system,sans-serif}main{width:min(520px,calc(100% - 32px));margin:8vh auto;padding:32px;background:#fff;border-radius:32px}h1{margin:0;font-size:30px;font-weight:500}p{color:#757a73}img{display:block;width:min(100%,300px);height:auto;margin:24px auto;border-radius:12px}.open{display:block;padding:15px 24px;border-radius:32px;background:#243b32;color:white;text-align:center;text-decoration:none;font-size:17px}.url{display:block;margin:20px 0;overflow-wrap:anywhere;color:inherit;font-size:12px}.note{font-size:12px;padding:16px;background:#f5f4ef;border-radius:16px;margin-top:24px}@media(prefers-color-scheme:dark){body{background:#080908;color:#f4f5ef}main{background:#171a17}.open{background:#e3ebd4;color:#203021}p{color:#a9afa3}.note{background:#242823}}</style><main><h1>游心 · 腾讯云</h1><p>扫描二维码，或直接打开云端应用。</p><img alt="游心腾讯云访问二维码" src="data:image/png;base64,${png.toString('base64')}"><a class="open" href="${url}" rel="noreferrer">打开腾讯云上的游心 ↗</a><a class="url" href="${url}" rel="noreferrer">${url}</a><p class="note">版本状态：当前腾讯云仍是旧版界面测试预览，最新本地修改尚未同步发布。<br>这是原有 CloudBase 托管入口，无需电脑保持开机或启动临时通道。首次访问如有测试域名提示，请按腾讯云页面提示继续。</p></main></html>`);
const cardPath=path.join(directory,'打开远程连接.html');
await writeFile(cardPath,(await readFile(cardPath,'utf8')).replace('版本状态：当前腾讯云仍是旧版界面测试预览，最新本地修改尚未同步发布。','版本状态：'+status));
console.log('Tencent CloudBase entry, URL shortcut and QR updated. '+status);
