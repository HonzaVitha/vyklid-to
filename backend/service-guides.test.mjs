import test from 'node:test';
import assert from 'node:assert/strict';
import {guides, guideDirectory, guideBody, regionalChoices} from '../tools/build-guides.mjs';
import {regional} from '../tools/regional-guides.mjs';
import {calculatorHref} from '../tools/area-calculator.mjs';
import manifest from './service-guides.json' with {type:'json'};
import areas from './areas.json' with {type:'json'};
import {seoRoute, seoControl, seoAssetResponse, sitemapUrls, publicSEO} from './seo.mjs';

test('TEST: actual guides, regional pilots, source links and handoffs match the reviewed manifest', ()=>{
  const seen = new Set();
  for(const [service, slugs] of Object.entries(manifest)){
    assert.deepEqual(Object.keys(guides[service]).sort(), [...slugs].sort());
    assert.equal(Object.keys(regional[service]).length,3);
    const directory = guideDirectory(service);
    for(const id of slugs){
      const g = guides[service][id], body = guideBody(service,id);
      const addr = 'https://' + service + '.zvladnem.to/sluzby/' + service + '/' + id;
      assert.ok(directory.includes('href="' + addr + '"'),id);
      assert.ok(body.includes('href="'+calculatorHref(service,g.area,g.preset)+'"'),id);
      assert.equal(g.steps.length,3);
      for(const sentence of [g.title,g.intro,g.question,...g.steps,g.tip]){
        assert.ok(!seen.has(sentence) && body.includes(sentence),sentence);
        seen.add(sentence);
      }
      if(g.area){
        const a = areas.find(a=>a.id===g.area);
        assert.ok(regionalChoices(service,a).includes('href="'+addr+'"'));
        assert.ok(body.includes('/lokalni/'+service+'/'+a.id));
      }
    }
  }
});

test('TEST: only explicit guide routes on the right host become canonical, previews and queries stay private', async()=>{
  globalThis.SEO_PRODUCTION = true;
  try {
    const prod=publicSEO({INQUIRIES_ENABLED:'true',PORTALS_ENABLED:'true'});
    const before={SEO_LAUNCH_APPROVED:'true'};
    const raw = '<html><head><meta name="robots" content="noindex,follow"></head><body></body></html>';
    const html = async (target,env)=>{
      const url = new URL(target);
      const response = new Response(raw,{headers:{'Content-Type':'text/html'}});
      const headers = new Headers(response.headers);
      headers.set('X-Robots-Tag','noindex');
      return seoAssetResponse(response,headers,new Request(url),url,env);
    };
    for(const [service,slugs] of Object.entries(manifest)){
      const host=service+'.zvladnem.to', urls=sitemapUrls(host,prod);
      const robots = new URL('https://'+host+'/robots.txt');
      const rules = await seoControl(new Request(robots),robots,prod).text();
      assert.equal(urls.length,240+slugs.length);
      assert.equal(seoRoute(new URL('https://'+host+'/sluzby/'+service+'/nezname')),null);
      for(const slug of slugs){
        const path='/sluzby/'+service+'/'+slug;
        const url='https://'+host+path;
        assert.ok(urls.includes(url)&&!sitemapUrls(host,before).includes(url));
        assert.ok(rules.includes('Allow: '+path+'$'));
        const duplicate = new URL('https://zvladnem.to'+path+'.html');
        assert.equal(seoControl(new Request(duplicate),duplicate,prod).headers.get('Location'),url);
        const live=await html(url,prod);
        assert.equal(live.headers.get('X-Robots-Tag'),'index, follow');
        assert.ok((await live.text()).includes('rel="canonical" href="'+url+'"'));
        for(const [u,env] of [[url,before],[url+'?qa=1',prod],['https://preview.workers.dev'+path,prod]]){
          const res=await html(u,env);
          assert.equal(res.headers.get('X-Robots-Tag'),'noindex');
          assert.doesNotMatch(await res.text(),/content="index,follow"/);
        }
      }
    }
  } finally {delete globalThis.SEO_PRODUCTION;}
});
