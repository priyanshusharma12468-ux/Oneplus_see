import express from 'express';
import rateLimit from 'express-rate-limit';
import releases from '../server/src/routes/releases.js';
import {errorMiddleware} from '../server/src/middleware/error.middleware.js';

const app=express();
app.set('trust proxy',1);
app.disable('x-powered-by');
app.use(rateLimit({windowMs:60000,limit:60}));
app.use(express.json({limit:'32kb'}));
app.use('/api/releases',(req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  if(req.path==='/check'||!req.headers.authorization?.startsWith('Bearer '))return res.sendStatus(401);
  if(req.method==='POST'&&!['create','build','test','approve','pause','fail','recover','cancel','archive'].includes(req.body?.op)){
    return res.status(403).json({error:{message:'Publishing is disabled.'}});
  }
  next();
},releases);
app.use(errorMiddleware);
export default app;
