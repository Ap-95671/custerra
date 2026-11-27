import assert from 'node:assert/strict';
import test from 'node:test';
import { https, origin, parse, point } from './hazards.ts';

test('mobile network configuration requires HTTPS except in loopback development', () => {
  assert.equal(origin('https://example.org',false),'https://example.org');
  assert.equal(origin('http://10.0.2.2:3001',true),'http://10.0.2.2:3001');
  assert.throws(() => origin('http://10.0.2.2:3001',false));
  assert.throws(() => origin('https://example.org/private',false));
  assert.equal(https('https://user@example.org/warning'),undefined);
  assert.equal(point(91,-181),undefined);
});

test('official source text and missing geometry stay distinct in the native view', () => {
  const warning = {
    id:'warning', title:'Official warning α', source:'NWS', sourceUrl:'https://www.weather.gov/',
    informationType:'OFFICIAL_WARNING', updatedAt:'2026-11-27T00:00:00Z',
  };
  const result = parse({ coverageStatus:'PARTIAL', retrievedAt:'2026-11-27T00:10:00Z',
    items:[{ event:warning, state:'ACTIVE' }, {
      event:{ ...warning, id:'point', geometry:{ type:'Point', coordinates:[-76.85,39.2] } },
      state:'ACTIVE',
    }],
  });
  assert.equal(result.coverage,'PARTIAL');
  assert.equal(result.items[0].point,undefined);
  assert.equal(result.items[0].title,'Official warning α');
  assert.deepEqual(result.items[1].point,{ latitude:39.2, longitude:-76.85 });
  assert.throws(() => parse({ items:[] }));
});
