// The caller supplies navigation already filtered for the current staff member.
export function staffWorkspace({area,title,links,actions='',body}) {
  return `<div class="admin-shell staff-workspace">
    <aside class="staff-rail"><a class="staff-brand" href="/ops/"><img src="/brand/roamind-mark.svg" width="30" height="30" alt="">地脉工作台</a>
    <details class="staff-directory"><summary><span>${area}</span><span>切换栏目</span></summary><nav class="admin-side" aria-label="工作台导航">${links}</nav></details></aside>
    <main class="admin-content"><header class="staff-heading"><div class="staff-crumb"><a href="/ops/">地脉</a><span aria-hidden="true">/</span>${area}</div><div class="admin-toolbar"><h1>${title}</h1>${actions?'<div class="admin-top-actions">'+actions+'</div>':''}</div></header>${body}</main></div>`;
}

// The desktop rail stays expanded. Mobile gives the working document priority.
export function syncStaffDirectory(){
  const directory=document.querySelector('.staff-directory');
  if(directory)directory.open=window.matchMedia('(min-width: 900px)').matches;
}


if(typeof window!=='undefined')window.matchMedia('(min-width: 900px)').addEventListener('change',syncStaffDirectory);
