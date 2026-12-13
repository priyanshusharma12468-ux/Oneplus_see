import {canDownload,downloadNotice} from './offline.js';
import { LANGUAGE_OPTIONS } from './oseeOptions.js';
import { apiFetch } from '../services/apiClient.js';

export const languages=Object.fromEntries([
  ...LANGUAGE_OPTIONS.map(l=>[l.code.toLowerCase(),l.id]),
  ['zh','Chinese'],['ko','Korean'],['it','Italian'],['pt','Portuguese'],['ru','Russian'],
  ['mr','Marathi'],['kn','Kannada'],['gu','Gujarati'],['ml','Malayalam'],['pa','Punjabi'],
  ['ur','Urdu'],['th','Thai'],['tr','Turkish'],['nl','Dutch'],['id','Indonesian'],
]);
export const codeFor=name=>Object.keys(languages).find(code=>languages[code]===name)||'en';

export function translate(values,file,signal) {
  const form=new FormData();
  for (const [name,value] of Object.entries(values)) if(value) form.append(name,value);
  if(file) form.append('image',file,'text.jpg');
  return apiFetch('/api/camera-translate',{method:'POST',body:form,signal});
}

export async function localTranslate(text,source,target) {
  if (source===target) throw Error('Choose two different languages.');
  if (!window.Translator) throw Error('This browser does not support downloaded translations. Try desktop Chrome.');
  const options={sourceLanguage:source,targetLanguage:target};
  const state=await window.Translator.availability(options);
  if(state==='unavailable') throw Error('This language pair is unavailable on this device.');
  if(state!=='available' && !canDownload()) throw Error(downloadNotice());
  const model=await window.Translator.create(options);
  try {
    if(!text) return null;
    return {original:text,translated:await model.translate(text),language:source,target,
      category:'On device',highlights:[],prices:[],offline:true};
  } finally {model.destroy();}
}

export async function convertPrices(prices,currency,signal) {
  const codes=[...new Set(prices.map(p=>p.currency).filter(code=>code!==currency))];
  if(!codes.length) return [];
  const response=await fetch('https://api.frankfurter.dev/v2/rates?base='+currency+'&quotes='+codes.join(','),{signal});
  if(!response.ok) throw Error('Rates unavailable');
  const rates=await response.json();
  const format=new Intl.NumberFormat(undefined,{style:'currency',currency});
  return prices.flatMap(p=>{
    const rate=rates.find(r=>r.quote===p.currency && r.base===currency && r.rate>0);
    return rate ? [p.quote+' ≈ '+format.format(p.amount/rate.rate)+' · '+rate.date] : [];
  });
}
