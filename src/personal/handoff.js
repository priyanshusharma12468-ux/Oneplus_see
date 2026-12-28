import {currentOwner} from '../utils/identity.js';
import {loadLocalScans} from '../utils/localScans.js';

// Keep images out of URLs and history state. Only a user-initiated handoff can open an editor.
let pending;
export function linkPhoto(scan,mode){
 const id=scan.scanId||scan.id;
 if(!id||!/^data:image\/(jpeg|png|webp);base64,/i.test(scan.imageUrl))return null;
 pending={id,mode,owner:currentOwner(),until:Date.now()+120000};
 return '/scan?idle=1&mode='+mode+'&fromScan='+encodeURIComponent(id);
}
export function readPhoto(id,mode){
 if(!id||pending?.id!==id||pending.mode!==mode||pending.owner!==currentOwner()||Date.now()>pending.until)return null;
 const scan=loadLocalScans().find(s=>(s.id===id||s.scanId===id)&&!s.metadataOnly);
 const match=/^data:(image\/(jpeg|png|webp));base64,([a-z0-9+/=]+)$/i.exec(scan?.imageUrl);
 if(!match)return null;
 const bytes=Uint8Array.from(atob(match[3]),c=>c.charCodeAt(0));
 return new File([bytes],'capture.'+match[2],{type:match[1]});
}
