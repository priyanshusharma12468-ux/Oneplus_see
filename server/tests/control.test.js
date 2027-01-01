import {test} from 'node:test';
import request from 'supertest';
import app from '../../admin/api.js';

test('standalone dashboard rejects anonymous and guest access',async()=>{
  await request(app).get('/api/releases/overview').expect(401);
  await request(app).get('/api/releases/overview').set('X-Luminous-Guest','a'.repeat(64)).expect(401);
  await request(app).get('/api/releases').expect(401);
  await request(app).get('/api/releases').set('X-Luminous-Guest','a'.repeat(64)).expect(401);
  await request(app).post('/api/releases/check').set('Authorization','Bearer invalid').send({}).expect(401);
});

test('standalone dashboard cannot publish or schedule even if distribution is enabled elsewhere',async()=>{
  for(const op of ['start','schedule','complete','expand','resume']){
    await request(app).post('/api/releases').set('Authorization','Bearer invalid').send({op}).expect(403);
  }
  await request(app).get('/api/scans').expect(404);
});
