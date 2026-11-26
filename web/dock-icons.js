// One 24px stroke family for the Web dock and generated native assets.
export const dockPaths={
 moments:'M6 3h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 8H2v13a2 2 0 0 0 2 2h12M5 16l4-4 3 3 3-5 5 6M10 7h.01',
 services:'M3 18h18M5 15a7 7 0 0 1 14 0v3H5v-3ZM10 4h4M12 4v4M2 21h20',
 tours:'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 21v-2a7 7 0 0 1 14 0v2M18 4a3 3 0 0 1 0 6M19 14a5 5 0 0 1 3 5v2M6 4a3 3 0 0 0 0 6M5 14a5 5 0 0 0-3 5v2',
 record:'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M16 3a2.1 2.1 0 0 1 3 3l-9 9-4 1 1-4 9-9ZM14 5l3 3'
};
export function dockIcon(name,size=24,color='currentColor'){
 return `<svg xmlns="http://www.w3.org/2000/svg" data-dock-icon="${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${dockPaths[name]||dockPaths.moments}"/></svg>`;
}
