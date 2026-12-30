import test from 'node:test';
import assert from 'node:assert/strict';
import areas from './areas.json' with {type:'json'};
import {calculatorHref, linkedModels} from '../tools/area-calculator.mjs';

test('TEST: all regional pages transfer the city and the chosen model to the proper calculator', () => {
  for (const {id} of areas) for (const service of ['vyklizeni','stehovani']) {
    const moving = service === 'stehovani';
    const base = 'https://' + service + '.zvladnem.to/' + (moving ? 'stehovani' : '');
    const fragment = moving ? '#rozsah' : '#kalkulace';
    const direct = base + '?locality=' + id;
    assert.equal(calculatorHref(service,id),direct + fragment);
    const links = [...linkedModels(service,id).matchAll(/href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;', '&'));
    assert.deepEqual(links, (moving ? ['&rooms=2'] : ['&service=flat&size=15','&service=item&size=2.5']).map(x=>direct+x+fragment));
  }
});

test('TEST: handoff never carries a private address, phone, routing estimate or other service parameters', () => {
  const data = {rooms:3, service:'item', size:4, firma:1, phone:'TEST', address:'TEST', km:25, note:'TEST'};
  assert.equal(calculatorHref('stehovani', null, data),'https://stehovani.zvladnem.to/stehovani?rooms=3&amp;firma=1#rozsah');
  assert.equal(calculatorHref('vyklizeni', null, data),'https://vyklizeni.zvladnem.to/?service=item&amp;size=4&amp;firma=1#kalkulace');
});
