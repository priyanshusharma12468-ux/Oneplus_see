import {folders} from '../personal/catalog.js';
import {loadUserPreferences} from './preferences.js';
import {loadScanCollections} from './scanCollections.js';
import { scoped, personalStorage } from '../utils/identity.js';
const LOCAL_SCANS_KEY = 'osee_local_scans_v1';
const MAX_CACHED_SCANS = 25;

function protectedKeys(c){
  return new Set([...c.saved,...c.liked,...c.important,...folders().flatMap(f=>f.items.filter(k=>k.startsWith('scan:')).map(k=>k.slice(5)))]);
}
export function loadLocalScans() {
  try {
    const raw = personalStorage().getItem(scoped(LOCAL_SCANS_KEY));
    const parsed = raw ? JSON.parse(raw) : [];
    const flags=loadScanCollections(),kept=protectedKeys(flags);
    return Array.isArray(parsed)?parsed.filter(s=>kept.has(s.id)||(!(s.expiresAt||flags.released[s.id])||Math.max(s.expiresAt||0,(flags.released[s.id]||0)+604800000)>Date.now())):[];
  } catch {
    return [];
  }
}

function persistLocalScans(list) {
  const {cacheExplanations,autoCleanup}=loadUserPreferences();
  const keep=protectedKeys(loadScanCollections());
  const bounded = list.filter((s,i)=>i<MAX_CACHED_SCANS||keep.has(s.id)).map(item=>{
    if(keep.has(item.id)) return item;
    if(!cacheExplanations){
      return {id:item.id,scanId:item.scanId,title:item.title,category:item.category,createdAt:item.createdAt,expiresAt:item.expiresAt,flags:item.flags,revision:item.revision,imageUrl:item.imageUrl,metadataOnly:true};
    }
    if(autoCleanup && Date.parse(item.createdAt)<Date.now()-30*86400000) return {...item,imageUrl:null,secondImageUrl:null};
    return item;
  });
  try {
    const raw=JSON.stringify(bounded);
    if(personalStorage().getItem(scoped(LOCAL_SCANS_KEY))!==raw) personalStorage().setItem(scoped(LOCAL_SCANS_KEY),raw);
    return true;
  } catch {
    // Keep explanations even when a single full-size photo fills storage.
    for (const keepCount of [3,1,0]) {
      const lighter=bounded.map((item,index)=>keep.has(item.id)||index<keepCount?item:{...item,imageUrl:null,secondImageUrl:null});
      try {
        personalStorage().setItem(scoped(LOCAL_SCANS_KEY),JSON.stringify(lighter));
        return true;
      } catch { /* Try a smaller set of previews. */ }
    }
  }
}

function cacheEntry(scan) {
  const sid = scan?.scanId || scan?.id;
  if (!sid || scan?.isSample) return;

  return {
    ...scan,
    id: sid,
    scanId: sid,
    agentLogs:undefined,
    revision:scan.revision,expiresAt:scan.expiresAt,secondImageUrl:scan.secondImageUrl,autoTranslation:scan.autoTranslation,intent:scan.intent,
    category: scan.category || 'general',
    output:scan.output, prompt:scan.prompt, directAnswer:scan.directAnswer, comparison:scan.comparison,
    title: scan.title || 'Scan',
    summary: scan.summary || '',
    details: Array.isArray(scan.details) ? scan.details : [],
    agentsUsed: Array.isArray(scan.agentsUsed) ? scan.agentsUsed : [],
    suggestedQuestions: Array.isArray(scan.suggestedQuestions) ? scan.suggestedQuestions : [],
    confidence: scan.confidence ?? null,
    sources: Array.isArray(scan.sources) ? scan.sources : [],
    nutritionProfile: scan.nutritionProfile || null,
    safetyPrecautions: Array.isArray(scan.safetyPrecautions) ? scan.safetyPrecautions : [],
    practicalTips: Array.isArray(scan.practicalTips) ? scan.practicalTips : [],
    buyInfo: scan.buyInfo || null,
    detectedQr: scan.detectedQr || null,
    imageUrl: scan.imageUrl || null,
    createdAt: scan.createdAt || new Date().toISOString(),
  };
}

export function cacheScans(scans){
  const entries=scans.map(cacheEntry).filter(Boolean);
  if(entries.length) persistLocalScans(entries);
}
export function upsertLocalScan(scan){
  const entry=cacheEntry(scan);
  if(!entry) return;
  return persistLocalScans([entry,...loadLocalScans().filter(item=>item.id!==entry.id)]);
}

export function removeLocalScan(scanId) {
  if (!scanId) return;
  const current = loadLocalScans().filter((item) => (item.id || item.scanId) !== scanId);
  persistLocalScans(current);
}

export function clearLocalScans() {
  try {
    personalStorage().removeItem(scoped(LOCAL_SCANS_KEY));
  } catch {
    // Ignore storage failures
  }
}

export function cleanScanCache(removeImages=false){
  const scans=loadLocalScans();
  if(scans.length) persistLocalScans(removeImages?scans.map(item=>({...item,imageUrl:null,secondImageUrl:null})):scans);
}
