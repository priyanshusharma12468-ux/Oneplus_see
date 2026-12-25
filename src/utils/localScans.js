import {loadUserPreferences} from './preferences.js';
import {loadScanCollections} from './scanCollections.js';
import { scoped, personalStorage } from '../utils/identity.js';
const LOCAL_SCANS_KEY = 'osee_local_scans_v1';
const MAX_CACHED_SCANS = 25;

export function loadLocalScans() {
  try {
    const raw = personalStorage().getItem(scoped(LOCAL_SCANS_KEY));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistLocalScans(list) {
  const {cacheExplanations,autoCleanup}=loadUserPreferences();
  const keep=new Set(loadScanCollections().saved);
  const bounded = list.slice(0, MAX_CACHED_SCANS).map(item=>{
    if(keep.has(item.id)) return item;
    if(!cacheExplanations){
      return {id:item.id,scanId:item.scanId,title:item.title,category:item.category,createdAt:item.createdAt,imageUrl:item.imageUrl,metadataOnly:true};
    }
    if(autoCleanup && Date.parse(item.createdAt)<Date.now()-30*86400000) return {...item,imageUrl:null,secondImageUrl:null};
    return item;
  });
  try {
    const raw=JSON.stringify(bounded);
    if(personalStorage().getItem(scoped(LOCAL_SCANS_KEY))!==raw) personalStorage().setItem(scoped(LOCAL_SCANS_KEY),raw);
  } catch {
    // Keep explanations even when a single full-size photo fills storage.
    for (const keepCount of [3,1,0]) {
      const lighter=bounded.map((item,index)=>index<keepCount?item:{...item,imageUrl:null,secondImageUrl:null});
      try {
        personalStorage().setItem(scoped(LOCAL_SCANS_KEY),JSON.stringify(lighter));
        return;
      } catch { /* Try a smaller set of previews. */ }
    }
  }
}

function cacheEntry(scan) {
  const sid = scan?.scanId || scan?.id;
  if (!sid || scan?.isSample) return;

  return {
    id: sid,
    scanId: sid,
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
  const entries=scans.slice(0,MAX_CACHED_SCANS).map(cacheEntry).filter(Boolean);
  if(entries.length) persistLocalScans(entries);
}
export function upsertLocalScan(scan){
  const entry=cacheEntry(scan);
  if(!entry) return;
  persistLocalScans([entry,...loadLocalScans().filter(item=>item.id!==entry.id)]);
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
