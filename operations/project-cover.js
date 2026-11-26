import { fail, sha, str } from '../server/core.js';

const maxBytes = 36 * 1024;
const invalid = () => fail(422, 'IMAGE_DATA', '请使用工作台重新选择和处理图片');
function pixelsOnly(base64) {
  let binary;
  try { binary = atob(base64); } catch { invalid(); }
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  if (bytes.length < 30 || bytes.length > maxBytes || binary.slice(0, 4) !== 'RIFF' ||
      binary.slice(8, 12) !== 'WEBP' || view.getUint32(4, true) + 8 !== bytes.length) invalid();
  let pixels;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) invalid();
    const type = binary.slice(offset, offset + 4);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + size + size % 2;
    if (end > bytes.length) invalid();
    if (type === 'VP8 ' || type === 'VP8L') {
      if (pixels || size < 10) invalid();
      let width, height;
      if (type === 'VP8 ') {
        if (bytes[start] & 1 || binary.slice(start+3, start+6) !== '\x9d\x01\x2a') invalid();
        width = view.getUint16(start+6, true) & 0x3fff;
        height = view.getUint16(start+8, true) & 0x3fff;
      } else {
        if (bytes[start] !== 0x2f) invalid();
        const dimensions = view.getUint32(start+1, true);
        width = 1 + (dimensions & 0x3fff);
        height = 1 + ((dimensions >>> 14) & 0x3fff);
      }
      if (!width || !height || Math.max(width, height) > 960) invalid();
      pixels = bytes.slice(offset, end);
      if (size % 2) pixels[pixels.length-1] = 0;
    } else if (!['VP8X','ICCP','EXIF','XMP '].includes(type)) {
      invalid();
    }
    offset = end;
  }
  if (!pixels) invalid();
  const clean = new Uint8Array(12 + pixels.length);
  clean.set([82,73,70,70,0,0,0,0,87,69,66,80]);
  new DataView(clean.buffer).setUint32(4, clean.length - 8, true);
  clean.set(pixels, 12);
  return btoa(String.fromCharCode(...clean));
}

export async function projectCover(input, previous) {
  if (input === undefined) return previous || null;
  if (input === null) return null;
  const encoded = str(input.base64, '项目封面', maxBytes * 4 / 3);
  const credit = str(input.credit, '摄影者或授权来源', 200);
  if (input.rights_confirmed !== true) fail(422, 'IMAGE_RIGHTS', '请确认有权在项目介绍中公开此图');
  const base64 = pixelsOnly(encoded);
  return {base64, credit, digest: await sha(base64)};
}

export function publicProject(row) {
  const {cover, ...fields} = JSON.parse(row.published);
  return {id: row.id, supplier_id: row.supplier_id, ...fields,
    ...(cover ? {image: '/api/v1/travel/projects/' + row.id + '/cover/' + cover.digest, image_credit: cover.credit} : {})};
}

export function publicProjectCover(row, digest) {
  const cover = row && JSON.parse(row.published)?.cover;
  if (!cover || cover.digest !== digest) fail(404, 'COVER_UNAVAILABLE', '这张项目封面已下架或尚未公开');
  return new Response(Uint8Array.from(atob(cover.base64), char => char.charCodeAt(0)), {headers: {
    'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'
  }});
}

