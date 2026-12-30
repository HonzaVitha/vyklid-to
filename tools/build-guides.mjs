import {mkdir, writeFile} from 'node:fs/promises';
import areas from '../backend/areas.json' with {type:'json'};
import slugs from '../backend/service-guides.json' with {type:'json'};
import {clearanceGuides} from './clearance-guides.mjs';
import {movingGuides} from './moving-guides.mjs';
import {regional} from './regional-guides.mjs';
import {calculatorHref} from './area-calculator.mjs';

export const guides = {
  vyklizeni: {...clearanceGuides, ...regional.vyklizeni},
  stehovani: {...movingGuides, ...regional.stehovani}
};
const services = {vyklizeni:'Vyklízení', stehovani:'Stěhování'};
const origin = k => 'https://' + k + '.zvladnem.to';
const mainURL = k => origin(k) + (k === 'stehovani' ? '/stehovani' : '/');
const landing = (k,slug) => origin(k) + '/sluzby/' + k + '/' + slug;
const link = (href,label) => '<a href="' + href + '">' + label + '</a>';
const guideLink = (k,slug) => link(landing(k,slug),guides[k][slug].title);
const areaLink = (k,a) => link(origin(k) + '/lokalni/' + k + '/' + a.id,services[k] + ' – ' + a.name);
const byArea = new Map(areas.map(a=>[a.id,a]));
const groups = {
  vyklizeni:[['Podle prostoru',['byty','domy','firmy','sklepy-a-garaze','odvoz-nabytku']],['Podle situace',['pozustalosti','po-najemnicich','pred-prodejem','pred-rekonstrukci','expres']]],
  stehovani:[['Co stěhujete',['byty','domy','firmy','nabytek']],['Jak stěhování naplánovat',['z-pronajmu','pri-rekonstrukci','mezi-mesty','expres']]]
};

export function guideDirectory(k) {
  const title = k === 'stehovani' ? 'Příprava na stěhování' : 'Příprava na vyklízení';
  return '<section class="guide"><h2>' + title + '</h2>' +
    [...groups[k],['Místní průvodci', Object.keys(regional[k])]].map(([heading,ids])=>
      '<details><summary>' + heading + '</summary><ul>' + ids.map(id=>'<li>' + guideLink(k,id) + '</li>').join('') + '</ul></details>'
    ).join('') + '</section>';
}

export function regionalChoices(k,a) {
  const local = Object.entries(regional[k]).find(([,g])=>g.area===a.id);
  const presetLinks = (k === 'stehovani' ? ['byty','domy','firmy','nabytek'] : ['byty','domy','firmy','sklepy-a-garaze','odvoz-nabytku'])
    .map(id=>{
      const g = guides[k][id];
      return link(calculatorHref(k, a.id, g.preset), g.label);
    }).join('');
  return '<details class="presets"><summary>Další možnosti kalkulace · ' + a.name +
    '</summary><p>Vyberte výchozí rozsah. V kalkulačce můžete všechny údaje změnit.</p><div>' +
    presetLinks + '</div></details>' + (local ? '<p>' + guideLink(k,local[0]) + '</p>' : '');
}

export function guideBody(k,slug) {
  const g = guides[k][slug], area = byArea.get(g.area);
  if(g.area && !area)throw Error('Missing guide area ' + g.area);
  const other = k === 'stehovani' ? 'vyklizeni' : 'stehovani';
  const related = g.related.map(id=>guideLink(k,id));
  if(g.other)related.push(guideLink(other,g.other));
  const crumbs = [['Zvládnem.to','https://zvladnem.to/'],[services[k],mainURL(k)],[g.title,landing(k,slug)]];
  const schema = {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))};
  const nearby = area ? '<p>' + areaLink(k,area) + (area.id.startsWith('praha-') ? ' · ' + link('https://parking.praha.eu/cs/mapa/','Mapa parkovacích zón v Praze') : '') + '</p>' : '';
  const cta = '<p class="cta">' + link(calculatorHref(k,g.area,g.preset),'Spočítat orientační cenu') + '</p>';
  const context = g.area ? '' : '<section><h2>Začněte výběrem místa</h2><p>Otevře se stejný odhad s vybranou lokalitou. Ulici a číslo doplníte v kalkulačce.</p><div class="presets">' +
    ['ceske-budejovice','trebon','praha-vinohrady','praha-smichov'].map(id=>link(calculatorHref(k,id,g.preset),byArea.get(id).name)).join('') + '</div></section>';
  return '<p>' + link(mainURL(k), services[k]) + ' / Příprava zakázky</p><h1>' + g.title + '</h1><p>' + g.intro + '</p>' +
    '<p class="preset-label"><strong>' + g.label + '</strong> · výchozí rozsah si upravíte v kalkulačce</p>' + cta +
    '<section class="steps-guide"><h2>' + g.question + '</h2><ol>' + g.steps.map(step=>'<li>'+step+'</li>').join('') + '</ol></section>' +
    '<p class="guide-tip">' + g.tip + '</p>' + nearby + context +
    '<div class="near"><h2>Související situace</h2>' + related.join('') + '</div><script type="application/ld+json">' + JSON.stringify(schema) + '</script>';
}

export async function buildGuides(out,page) {
  for(const [k,ids] of Object.entries(slugs)){
    if(ids.length!==Object.keys(guides[k]).length || new Set(ids).size!==ids.length)throw Error('Unexpected public guide count');
    const folder = new URL('sluzby/' + k + '/',out);
    await mkdir(folder,{recursive:true});
    for(const id of ids){
      const g = guides[k][id];
      const data = {'@type':'Service',name:g.title,url:landing(k,id),serviceType:services[k],
        areaServed:g.area ? {'@type':g.area.startsWith('praha-')?'Place':'City',name:byArea.get(g.area).name} : ['Praha','Jihočeský kraj','Středočeský kraj']};
      await writeFile(new URL(id+'.html',folder),page(g.title,g.intro,guideBody(k,id),data));
    }
  }
}
