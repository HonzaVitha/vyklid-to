const field=document.querySelector('#find-place');
const sections=[...document.querySelectorAll('main section')];
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const rows=sections.flatMap(section=>[...section.querySelectorAll('.row')].map(row=>[row,normalize(row.querySelector('strong').textContent)]));
field.closest('label').hidden=false;
field.oninput=()=>{
 const q=normalize(field.value).replace(/^praha(\d)/,'praha $1');
 let count=0;
 for(const [row,name] of rows){
  row.hidden=!q.split(' ').every(w=>/^\d+$/.test(w)?name.split(' ').includes(w):name.includes(w));
  if(!row.hidden)count++;
 }
 for(const s of sections)s.hidden=!s.querySelector('.row:not([hidden])');
 document.querySelector('#place-count').textContent=count?'Počet lokalit: '+count:'Zkuste název bez čísla nebo vyberte jinou obec.';
 document.querySelector('#jump-groups').hidden=!!q;
};
field.oninput();
