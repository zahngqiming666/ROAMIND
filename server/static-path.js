import path from 'node:path';
export function staticFile(root,pathname){
 if(pathname==='/ops'||pathname==='/ops/')return path.join(root,'operations/ui/index.html');
 if(['/ops/desk.js','/ops/desk.css','/ops/catalog-maintenance.js','/ops/catalog-maintenance.css','/ops/project-cover.js','/ops/project-editor.js','/ops/featured-journal.js','/ops/featured-journal.css','/ops/tour-workspace.js','/ops/tour-workspace.css'].includes(pathname))return path.join(root,'operations/ui',path.basename(pathname));
 if(pathname==='/')return path.join(root,'web/index.html');
 if(pathname==='/journey-track.js')return path.join(root,'web/journey-track.js');
 if(pathname==='/travel-sections.js')return path.join(root,'web/travel-sections.js');
 if(pathname==='/capture-layout.js')return path.join(root,'web/capture-layout.js');
 if(['/dock-icons.js','/profile-avatar.js','/photo-exif.js'].includes(pathname))return path.join(root,'web',pathname.slice(1));
 if(pathname==='/app-appearance.js')return path.join(root,'web/app-appearance.js');
 if(pathname==='/service-request-context.js')return path.join(root,'web/service-request-context.js');
 if(pathname==='/journey-media-metadata.js')return path.join(root,'web/journey-media-metadata.js');
 if(pathname==='/account-local-cleanup.js')return path.join(root,'web/account-local-cleanup.js');
 if(['/profile-travel.js','/journey-travel-context.js','/journey-location-model.js','/dialogue-unread.js'].includes(pathname))return path.join(root,'web',pathname.slice(1));
 if(['/app-motion.js','/journey-canvas.js', '/journey-paper.js','/journey-memory.js','/journey-plan-consultation.js','/journey-copy.js','/journey-services.js','/journey-sharing.js','/journey-published-view.js','/journey-collaboration.js','/journey-bootstrap.js','/journey-offline.js','/journey-offline-engine.js','/journey-map.js','/app-shell.js','/journeys-ui.js','/journal-design.js','/journey-drafts.js','/journey-media.js','/journey-model.js','/client.js','/v12.js','/route-view.js','/poster.js','/icons.js','/services-ui.js','/completion-ui.js','/dialogue-ui.js','/vendor/qrcodegen.js','/scene-design.js','/book-motion.js','/editorial-pages.js','/visual-home.js','/visual-motion.js','/notebook-model.js','/notebooks-ui.js','/operations-ui.js','/staff-workspace.js'].includes(pathname))return path.join(root,'web',pathname.slice(1));
 let decoded;try{decoded=decodeURIComponent(pathname).replaceAll('\\','/')}catch{return null}
 if(decoded.includes('\0'))return null;
 const directory=path.resolve(root,'public');
 const filename=path.resolve(directory,'.'+decoded);
 return filename.startsWith(directory+path.sep)?filename:null;
}

