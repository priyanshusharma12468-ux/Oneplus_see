import {loadUserPreferences} from './preferences.js';

export const modelCache='luminous-offline-v1';
export function canDownload(){
  return navigator.onLine && (!loadUserPreferences().wifiOnly || navigator.connection?.type==='wifi');
}
export function downloadNotice(){
  if(!navigator.onLine) return 'Connect to the internet to download.';
  return 'Wi-Fi could not be confirmed. Connect to Wi-Fi or turn off Wi-Fi-only downloads.';
}
export async function installed(){
  return Boolean(window.caches && await caches.match('/index.html',{cacheName:modelCache}));
}
export async function downloadRecognition(){
  if(!canDownload()) throw Error(downloadNotice());
  if(!navigator.serviceWorker || !window.caches || !import.meta.env.PROD) throw Error('Offline downloads require the deployed app on a secure connection.');
  await navigator.serviceWorker.register('/offline-worker.js');
  await navigator.serviceWorker.ready;
  const manifest=await fetch('/offline-assets.json',{cache:'no-store'});
  const assets=await manifest.json();
  if(!Array.isArray(assets) || !assets.length || assets.some(url=>!/^\/assets\/[\w.-]+$/.test(url))) throw Error('App download list unavailable.');
  const cache=await caches.open(modelCache);
  const urls=[...assets,'/live-detector.js','/efficientdet_lite0.tflite','/index.html'];
  await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
  for(const key of await cache.keys()) if(!urls.includes(new URL(key.url).pathname)) await cache.delete(key);
}
