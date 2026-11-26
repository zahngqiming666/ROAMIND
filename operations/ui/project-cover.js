async function makeCover(file) {
  if (file.size > 20 * 1024 * 1024) throw Error('请选择 20 MB 以内的图片');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    for (const edge of [960, 720, 520, 360]) {
      const scale = Math.min(edge / Math.max(bitmap.width, bitmap.height), 1);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d', {alpha: false});
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL('image/webp', 0.76);
      if (encoded.startsWith('data:image/webp;base64,') && encoded.length < 49152)
        return encoded.slice(encoded.indexOf(',') + 1);
    }
    throw Error('无法生成合适大小的项目封面，请选择其他图片');
  } finally { bitmap.close(); }
}

export function editCover(form, previous) {
  const preview = form.querySelector('[data-cover-preview]');
  const picker = form.querySelector('[data-cover-file]');
  const remove = form.querySelector('[data-cover-remove]');
  const credit = form.querySelector('[data-cover-credit]');
  const rights = form.querySelector('[data-cover-rights]');
  let next = previous?.base64 || '', changed = false, pending = false, revision = 0;
  function draw() {
    preview.hidden = !next;
    if (next) preview.src = 'data:image/webp;base64,' + next;
    else preview.removeAttribute('src');
    rights.required = !!next && changed;
    credit.required = !!next;
  }
  credit.value = previous?.credit || '';
  credit.oninput = () => { changed = true; rights.checked = false; draw(); };
  picker.onchange = async () => {
    if (!picker.files.length) return;
    const ticket = ++revision;
    pending = true; picker.setCustomValidity('');
    try {
      const base64 = await makeCover(picker.files[0]);
      if (ticket !== revision) return;
      next = base64; changed = true; rights.checked = false; draw();
    } catch (error) {
      if (ticket === revision) { picker.setCustomValidity(error.message); picker.reportValidity(); }
    } finally { if (ticket === revision) pending = false; }
  };
  remove.onclick = () => { revision++; pending = false; changed = true; next = ''; picker.value = ''; picker.setCustomValidity(''); credit.value = ''; rights.checked = false; draw(); };
  draw();
  return () => {
    if (pending) throw Error('封面还在本机处理中，请稍后保存');
    if (!changed) return {};
    return {cover: next ? {base64: next, credit: credit.value.trim(), rights_confirmed: rights.checked} : null};
  };
}

