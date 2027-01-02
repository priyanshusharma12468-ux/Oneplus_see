import {registerPlugin} from '@capacitor/core';
import {App} from '@capacitor/app';
import {Network} from '@capacitor/network';
import {StatusBar,Style} from '@capacitor/status-bar';
import {Keyboard} from '@capacitor/keyboard';
import {SplashScreen} from '@capacitor/splash-screen';
import {Share} from '@capacitor/share';
import {Filesystem,Directory} from '@capacitor/filesystem';

const vault=registerPlugin('SessionVault');
export const storage={
  getItem:async key=>(await vault.access({key,action:'get'})).value??null,
  setItem:(key,value)=>vault.access({key,value,action:'set'}),
  removeItem:key=>vault.access({key,action:'remove'})
};

export async function exportFile(file,download){
  const directory=download?Directory.Data:Directory.Cache;
  const path='exports/'+Date.now()+'-'+file.name.replace(/[^a-z0-9._-]/gi,'_');
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
  const {uri}=await Filesystem.writeFile({path,directory,data,recursive:true});
  await Share.share({files:[uri]});
}

export function start(){
  const root=document.documentElement;
  const style=()=>StatusBar.setStyle({style:root.dataset.theme==='dark'?Style.Dark:Style.Light}).catch(()=>{});
  new MutationObserver(style).observe(root,{attributes:true,attributeFilter:['data-theme']});
  style();
  SplashScreen.hide().catch(()=>{});
  Keyboard.addListener('keyboardDidShow',()=>document.activeElement?.scrollIntoView?.({block:'nearest'}));
  App.addListener('backButton',({canGoBack})=>{
    const dialog=Array.from(document.querySelectorAll('dialog[open],[role="dialog"]')).at(-1);
    if(dialog){
      const event=new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});
      if(dialog.dispatchEvent(event))dialog.querySelector('button[aria-label^="Close"]')?.click();
    }else if(canGoBack)history.back();
    else App.minimizeApp();
  });
  Network.addListener('networkStatusChange',({connected})=>window.dispatchEvent(new Event(connected?'online':'offline')));
  App.addListener('appStateChange',({isActive})=>{
    if(!isActive)return;
    Network.getStatus().then(({connected})=>{if(connected)window.dispatchEvent(new Event('online'));})
      .catch(()=>{if(navigator.onLine)window.dispatchEvent(new Event('online'));});
    window.dispatchEvent(new Event('focus'));
  });
  if(!navigator.share)navigator.share=({url,text,title})=>Share.share({url,text,title});
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href]');
    if(!a||a.origin===location.origin||a.download)return;
    if(['https:','mailto:','tel:'].includes(a.protocol))a.target='_system';
    else if(!['blob:','data:'].includes(a.protocol))e.preventDefault();
  },true);
}
