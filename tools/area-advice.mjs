// Access questions, not promises of parking, permits, crews or local offices.
const advice={
 'praha-vinohrady':['Výtah v mezipatře? Spočítejte i schody k bytu. U dlouhé skříně změřte nejužší otočku schodiště a přidejte fotku podesty.','U pozůstalosti v předním domě ověřte, jestli do zakázky patří také sklep ve dvoře nebo půdní kóje. U každého prostoru popište cestu zvlášť.'],
 'praha-liben':['U adresy v okolí Palmovky pošlete řidiči konkrétní stranu domu. Kromě čísla ulice pomůže údaj, zda se stěhuje z obchodního přízemí, nebo z bytu nad ním.','U vyklízení provozovny oddělte vybavení výlohy od věcí v zázemí. Pokud se do skladu chodí jinou branou, vyfoťte oba vstupy.'],
 'praha-stare-mesto':['Pokud auto nemůže přijet až ke vchodu, zjistěte, zda lze použít vozík. Pro převoz skla nebo obrazů je důležitý také povrch cesty.','Před předáním bytu domluvte čas pro odnos objemných kusů. Uveďte, které dveře společných prostor musí někdo odemknout.'],
 'praha-mala-strana':['U domu ve svahu popište, ze které strany je vstup bez schodů. Fotka od místa zastavení ukáže víc než samotné číslo patra.','Při odnosu ze suterénu změřte průchod pod klenbou a šířku dveří. U velkých skříní pomůže snímek spojů kvůli rozebrání.'],
 'praha-zizkov':['Při stěhování přes pavlač zkontrolujte šířku u zábradlí. Nezapomeňte na otočku mezi dveřmi bytu a schodištěm.','Pokud se věci odnášejí z více pater, pošlete snímky zvlášť za byt, sklep a půdu. Připište, kam až jede výtah.'],
 'praha-smichov':['U kanceláře si předem vyžádejte označení rampy. Ověřte také čas, na který lze rezervovat výtah na nové adrese.','Při vracení pronajaté kanceláře určete, které vestavěné prvky patří majiteli. Techniku a archiv uveďte zvlášť.'],
 'praha-karlin':['Při přesunu do administrativní budovy koordinujte příjezd s recepcí. Krabice označte patrem a číslem kanceláře.','Před odvozem inventáře z provozovny ověřte, kdo odpojí zařízení. Označte vybavení, které má zůstat nájemci.'],
 'praha-dejvice':['V rohovém domě uveďte adresu bytu i ulici, odkud je možné přinést nábytek. U delšího stolu změřte kabinu výtahu.','Při odvozu z více sklepních kójí přiložte fotku každé z nich. Označte věci sousedů a společné vybavení domu.'],
 'ceske-budejovice':['U přesunu z centra do jiné části Budějovic uveďte oba vjezdy. Do poptávky patří i čas předání nových klíčů, aby naložené auto nemuselo čekat.','U bytu u náměstí vyfoťte průjezd do dvora a označte věci k ponechání. Zvlášť vypište elektrospotřebiče a počet sklepních kójí.'],
 'trebon':['Při přesunu z historického centra směrem na Břilice pošlete místo nakládky i skutečný příjezd k novému domu. U rekreačního objektu pomůže číslo evidenční.','U domu ve Staré nebo Nové Hlíně doplňte název části obce. U stodoly rozlište vybavení k odvozu od samostatně uloženého dřeva či suti.'],
 'cesky-krumlov':['Při stěhování v historickém centru si před rezervací auta ověřte u města možnost příjezdu ke konkrétnímu domu. U schodiště ve svahu označte vhodnější vstup.','U podkrovního bytu připojte rozměry schodiště pod šikminou. Jestli je odvoz možný jen v určitou hodinu, napište ji předem.'],
 'tabor':['U domu v okolí Žižkova náměstí vyznačte vjezd z boční ulice. Přesun ze dvora na ulici může vyžadovat další manipulaci.','Při vyklízení více úrovní sklepa doplňte hloubku pod úrovní ulice a fotku schodů. Těžké kovové kusy popište samostatně.']
};
export function adviceFor(a,move,examples){
 const custom=advice[a.id];
 if(custom)return custom[move?0:1];
 const first=examples[0],other=examples.find(x=>x[1]!==first[1]&&x[0]!==first[0]);
 if(other&&first[1]!==first[0]&&other[1]!==other[0]){
  const pair=first[0]+' ('+first[1]+') a '+other[0]+' ('+other[1]+')';
  return move?'Příklad trasy mezi dvěma místy: '+pair+'. U každého vchodu uveďte patro a výtah zvlášť.':'Příklady míst pro odvoz: '+pair+'. Pokud se vyklízí více objektů, rozdělte fotografie a výčet vybavení podle adres.';
 }
 return move?'Máte v adrese „'+first[0]+'“? K vyzvednutí přidejte číslo domu, patro a čas převzetí klíčů. Pro vykládku uveďte údaje zvlášť.':'Máte v adrese „'+first[0]+'“? Přiložte pohled od domu směrem k autu a fotku největšího kusu, který je potřeba vynést.';
}
