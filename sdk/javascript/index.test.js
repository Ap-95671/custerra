import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { CusterraClient, CusterraError, verifyWebhook } from './index.js';

test('sandbox contracts and errors keep the credential on the selected origin', async () => {
  const key='cst_sbx_'+Buffer.alloc(32).toString('base64url');
  let response=new Response('{"scope":"SYNTHETIC_FIXTURE"}');
  const client=new CusterraClient({origin:'https://api.example.org',key,environment:'sandbox',fetcher:(url,options)=>{
    assert.equal(new URL(url).pathname,'/api/v1/sandbox/hazards/nearby');
    assert.equal(options.headers.authorization,'Bearer '+key);
    assert.equal(options.redirect,'manual');
    return response;
  }});
  assert.equal((await client.nearby({latitude:10,longitude:20})).scope,'SYNTHETIC_FIXTURE');
  response=new Response('{}',{status:429,headers:{'Retry-After':'12'}});
  await assert.rejects(client.nearby({latitude:0,longitude:0}),error=>error instanceof CusterraError && error.retryAfter==='12');
  assert.throws(()=>new CusterraClient({origin:'https://api.example.org',key}),/environment/);
});

test('only fresh, byte-exact webhook content can enter the atomic replay store', async () => {
  const random=Buffer.alloc(32,11),secret=random.toString('base64url');
  const id='b789af42-a79f-4c76-a2d7-edd97e749ad0', now=1795750000, body=Buffer.from('{"synthetic":true}');
  const headers={'Custerra-Delivery':id,'Custerra-Timestamp':String(now),'Custerra-Key-Version':'1',
    'Custerra-Signature':'v1='+createHmac('sha256',random).update(`v1.${now}.${id}.1.`).update(body).digest('hex')};
  const seen=new Set();
  function remember(value) { if(seen.has(value)) return false; seen.add(value); return true; }
  assert.equal(await verifyWebhook({secret,headers,body,remember,now:now+301}),false);
  assert.equal(await verifyWebhook({secret,headers,body:Buffer.from('{}'),remember,now}),false);
  assert.equal(seen.size,0);
  assert.equal(await verifyWebhook({secret,headers,body,remember,now}),true);
  assert.equal(await verifyWebhook({secret,headers,body,remember,now}),false);
});
