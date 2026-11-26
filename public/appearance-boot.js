/* Restore the device preference before the first stylesheet paints. */
(()=>{
 let preference='system';
 try{const saved=localStorage.getItem('yx-appearance');if(['system','light','dark'].includes(saved))preference=saved;}catch{}
 const dark=preference==='dark'||preference==='system'&&globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches;
 document.documentElement.dataset.appearance=dark?'dark':'light';
 document.documentElement.dataset.appearancePreference=preference;
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#080808':'#ffffff');
})();
