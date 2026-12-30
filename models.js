import {estimate,getPriceList,watchPricing} from './pricing.js';
import {translate as t} from './i18n.js';
const nodes=document.querySelectorAll('[data-model]');
function update(){
 const list=getPriceList();
 for(const node of nodes){
  node.textContent=t('Cena na dotaz');
  if(!list)continue;
  const rooms=Number(node.dataset.model),entry={floor:0,lift:0};
  try{
   const q=estimate(node.dataset.model==='sofa'?{service:'item',size:2.5,fill:1,floor:0,elevator:'none',carry:0}:node.dataset.model==='office'?{service:'item',size:4,fill:1,floor:0,elevator:'none',carry:0}:rooms?{service:'moving',rooms,vehicle:'van',km:20,from:entry,to:entry}:{service:'flat',size:15,fill:1,floor:0,elevator:'none',carry:0},list);
   const fmt=n=>n.toLocaleString(document.documentElement.lang==='en'?'en-GB':'cs-CZ');
   node.textContent=fmt(q.min_czk)+'–'+fmt(q.max_czk)+' Kč';
  }catch{ /* A changed tariff must never leave a stale price visible. */ }
 }
}
if(nodes.length){watchPricing(update);update();}
if(new URLSearchParams(location.search).get('firma')==='1'){
 const title=document.querySelector('[data-firm]');
 if(title){title.textContent=title.dataset.firm;
  const en=document.documentElement.lang==='en',moving=!!document.querySelector('#moving');
  const box=document.querySelector('.models div');
  box.querySelector('b').textContent=moving?(en?'Two offices':'Dvě kanceláře'):(en?'Office clearance':'Vyklízení kanceláře');
  if(!moving){
   box.querySelector('strong').dataset.model='office';
   box.querySelector('small').textContent=en?'Furniture only · ground floor · carry up to 10 m':'Několik kusů nábytku · přízemí · k autu do 10 m';
   update();
  }
  document.querySelector('.scene').src='/assets/van.webp';}
}
