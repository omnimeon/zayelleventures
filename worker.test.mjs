import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {validate} from './worker.mjs';

const date = new Date(Date.now()+86400000*14).toISOString().slice(0,10);
const good = {name:'Deployment test', organisation:'Test organisation', email:'tester@example.com',
  phone:'+254 700 000 000', service:'Brand activations', date, location:'Nairobi', personnel:'10', website:''};
let sent;
const baseEnv = () => ({
  BOOKING_EMAIL:{send:async x=>{sent=x; return {messageId:'test'};}},
  BOOKING_IP_LIMIT:{limit:async()=>({success:true})},
  BOOKING_TOTAL_LIMIT:{limit:async()=>({success:true})},
  ASSETS:{fetch:async()=>new Response('asset')}
});
function req(data=good, overrides={}) {
  return new Request('https://zayelleventures.com/api/booking',{
    method:'POST', headers:{Origin:'https://zayelleventures.com','Content-Type':'application/json',
      'CF-Connecting-IP':'192.0.2.1','Sec-Fetch-Site':'same-origin'}, body:JSON.stringify(data),...overrides
  });
}
test('success: fixed business inbox, reply-to visitor, subject and every field',async()=>{
  const r=await worker.fetch(req(),baseEnv()); assert.equal(r.status,200);
  assert.equal((await r.json()).ok,true);
  assert.equal(sent.to,'zayelleventuresltd@gmail.com'); assert.equal(sent.from.email,'info@zayelleventures.com');
  assert.equal(sent.replyTo,good.email); assert.match(sent.subject,/Brand activations/);
  for(const val of [good.name,good.organisation,good.email,good.phone,good.service,good.location,good.personnel]) assert.ok(sent.text.includes(val));
});
test('reject invalid inputs, including injection, spam trap and past date; no delivery',async()=>{
  for(const bad of [{name:''},{email:'bad'},{email:'a@example.com\r\nBcc: injected@example.com'},
    {phone:'not a phone'},{service:'Invalid'},{website:'spam'},{personnel:'0'},
    {date:'2000-01-01'},{date:'2027-02-31'},{location:'x'.repeat(151)}]){
    sent=null;const r=await worker.fetch(req({...good,...bad}),baseEnv());assert.equal(r.status,422,JSON.stringify(bad));assert.equal(sent,null);
  }
});
test('Nairobi date boundary and optional fields',()=>{
  const now=new Date('2026-12-29T21:30:00Z');
  assert.throws(()=>validate({...good,date:'2026-12-29'},now));
  assert.equal(validate({...good,date:'2026-12-30',organisation:'',personnel:''},now).date,'2026-12-30');
});
test('no GET, cross-origin, unsupported content type, malformed and oversized JSON',async()=>{
  const env=baseEnv(); sent=null;
  assert.equal((await worker.fetch(new Request('https://zayelleventures.com/api/booking'),env)).status,405);
  assert.equal((await worker.fetch(req(good,{headers:{Origin:'https://other.example','Content-Type':'application/json'}}),env)).status,403);
  assert.equal((await worker.fetch(req(good,{headers:{Origin:'https://zayelleventures.com','Content-Type':'text/plain'}}),env)).status,415);
  assert.equal((await worker.fetch(req(good,{body:'{'}),env)).status,400);
  assert.equal((await worker.fetch(req(good,{body:'x'.repeat(12300)}),env)).status,413);
  assert.equal(sent,null);
});
test('rate limits and mail outages produce explicit failures',async()=>{
  sent=null;
  const env=baseEnv();env.BOOKING_IP_LIMIT.limit=async()=>({success:false});
  const r=await worker.fetch(req(),env);assert.equal(r.status,429);assert.equal(r.headers.get('Retry-After'),'60');assert.equal(sent,null);
  const env2=baseEnv();env2.BOOKING_TOTAL_LIMIT.limit=async()=>({success:false});
  assert.equal((await worker.fetch(req(),env2)).status,429);assert.equal(sent,null);
  const env3=baseEnv();env3.BOOKING_EMAIL.send=async()=>{throw new Error('failure')};
  assert.equal((await worker.fetch(req(),env3)).status,503);
});
test('static assets and unknown API paths are isolated',async()=>{
  const env=baseEnv();
  assert.equal(await (await worker.fetch(new Request('https://zayelleventures.com/'),env)).text(),'asset');
  assert.equal((await worker.fetch(new Request('https://zayelleventures.com/api/other'),env)).status,404);
});

