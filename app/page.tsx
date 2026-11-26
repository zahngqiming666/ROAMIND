'use client';
import { useEffect } from 'react';
export default function Home() {
 useEffect(()=>{import('../web/client.js')},[]);
 return <><div id="youxin-root"><main className="loading">正在连接游心…</main></div><div id="toast" role="status" aria-live="polite" /></>;
}
