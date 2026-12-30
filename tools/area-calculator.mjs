import {localModel} from './compact.mjs';

export const examples = {
  vyklizeni: [
    ['Upravit odhad pro byt 3+kk', {service:'flat', size:15}],
    ['Upravit odvoz sedačky', {service:'item', size:2.5}]
  ],
  stehovani: [
    ['Upravit stěhování 2+kk', {rooms:2}]
  ]
};

// Only public area IDs and calculator presets belong in the handoff.
// Street, house number and destination are chosen by the visitor.
export function calculatorHref(service, locality, preset={}) {
  const moving = service === 'stehovani';
  const query = new URLSearchParams(locality ? {locality} : {});
  for (const key of moving ? ['rooms','firma'] : ['service','size','firma']) {
    if (Object.hasOwn(preset, key)) query.set(key, preset[key]);
  }
  const params = query.size ? '?' + query.toString().replaceAll('&', '&amp;') : '';
  return 'https://' + service + '.zvladnem.to/' + (moving ? 'stehovani' : '') +
    params + (moving ? '#rozsah' : '#kalkulace');
}

export function linkedModels(service, locality) {
  const choices = examples[service];
  let i = 0;
  const html = localModel(service === 'stehovani').replaceAll('</small>', () => {
    const [label, preset] = choices[i++];
    return '</small><a href="' + calculatorHref(service, locality, preset) + '">' + label + '</a>';
  });
  if (i !== choices.length) throw Error('Missing local model for ' + service);
  return html;
}
