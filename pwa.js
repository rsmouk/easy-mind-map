const here = new URL('.',document.currentScript.src);
document.getElementById('languages').onchange = e => location.assign(new URL(e.target.value,here));
document.getElementById('aboutBtn').onclick = () => document.getElementById('about').showModal();
const installButton=document.getElementById('installBtn');
let pendingInstall;
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();
 pendingInstall=event;
 installButton.hidden=false;
});
installButton.onclick=async()=>{
 if(!pendingInstall)return;
 await pendingInstall.prompt();
 pendingInstall=null;installButton.hidden=true;
};
window.addEventListener('appinstalled',()=>installButton.hidden=true);
if('serviceWorker' in navigator)navigator.serviceWorker.register(new URL('sw.js',here),{scope:here.href}).catch(console.warn);
