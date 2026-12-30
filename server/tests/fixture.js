import express from 'express';
import {createApp as server} from '../src/app.js';

// Existing provider fixtures test parsing independently of Supabase.
// guest.test.js exercises the actual database function and cookie flow.
export function createApp(){
  const app=server();
  app.locals.guestRpc=async()=>({data:{scans:0,chats:0}});
  return express().use((req,res,next)=>{
    req.headers.cookie='luminous_visit='+'a'.repeat(64);
    next();
  }).use(app);
}
