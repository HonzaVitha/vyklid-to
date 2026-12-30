// Service-specific preparation advice. No fictional jobs, prices or guaranteed availability.
const flat = {service:'flat', size:15};
const house = {service:'house', size:36};
const sofa = {service:'item', size:2.5};
export const clearanceGuides = {
  byty: {
    title:'Vyklízení bytů', preset:flat, label:'Byt 3+kk',
    intro:'Bude se vyklízet celý byt, nebo jen některé pokoje? Zvolte dispozici, upravte množství vybavení a zkontrolujte přístup k autu.',
    question:'Co ovlivní cenu stejně velkých bytů?',
    steps:[
      'Spočítejte vysoké skříně, postele a sedačky. U každého kusu odhadněte, jestli projde dveřmi vcelku.',
      'Uveďte, kam dojede výtah. Když staví v mezipatře, popište i zbývající schody.',
      'Sklepní kóji, balkon a půdu napište zvlášť. Pro každý prostor pomůže jedna přehledová fotka.'
    ],
    tip:'Pokud v bytě zbývá jen několik kusů, porovnejte odhad za celý byt s volbou Nábytek. V poptávce pak vypište jen věci určené k odvozu.',
    related:['odvoz-nabytku','po-najemnicich','byty-praha-vinohrady']
  },
  domy: {
    title:'Vyklízení domů', preset:house, label:'Dům s 5 až 6 místnostmi',
    intro:'Samotný počet pokojů často podcení práci na půdě nebo v dílně. Rozdělte dům na části a u každé si zapište, kudy půjdou věci ven.',
    question:'Jak sepsat rozsah bez měření každé skříně?',
    steps:[
      'Začněte obytnými místnostmi. Stejné židle nebo krabice stačí spočítat, u skříní popište přibližnou velikost.',
      'Projděte vedlejší stavby. U dílny uveďte těžké stroje, ve sklepě zavařovací sklenice a na půdě omezený průlez.',
      'Změřte šířku brány a zvažte, jestli se dá nakládat ve dvoře. Pokud je přístup jen ze silnice, odhadněte délku odnosu.'
    ],
    tip:'Dvě fotky z protějších rohů pomohou odlišit jednu řadu krabic od plné místnosti. Pro více budov připojte stručný seznam, ke které části fotky patří.',
    related:['sklepy-a-garaze','pozustalosti','domy-trebon']
  },
  pozustalosti: {
    title:'Vyklízení pozůstalostí', preset:flat, label:'Byt 3+kk',
    intro:'Na rozhodování o osobních věcech si nechte čas. Nejdřív se s rodinou domluvte, co zůstává, co odvezete sami a které věci lze předat firmě.',
    question:'Jak předejít odvozu něčeho důležitého?',
    steps:[
      'Doklady, klíče, fotografie a cennosti dejte na bezpečné místo. Tyto věci nefoťte do poptávky.',
      'Vyhraďte pokoj nebo skříň pro věci, o kterých se teprve rozhoduje. Označte je a řekněte o nich při předání bytu.',
      'Předem určete, komu zavolat při nálezu osobních věcí. S firmou si potvrďte, co se stane s obsahem zásuvek a uzavřených krabic.'
    ],
    tip:'Nemusíte vyřešit celý dům najednou. Pokud má první návštěva zahrnout jen kuchyň a sklep, napište to do poznámky. Při dalším odvozu se doprava řeší zvlášť.',
    related:['pozustalosti-ceske-budejovice','byty','domy']
  },
  firmy: {
    title:'Vyklízení firem a kanceláří', preset:{service:'item',size:4,firma:1}, label:'Několik kusů kancelářského nábytku',
    intro:'Před vrácením kanceláře oddělte majetek pronajímatele od vybavení firmy. U skladů a větších provozů přiložte soupis místo odhadu podle velikosti bytu.',
    question:'Které údaje potřebuje posádka před příjezdem?',
    steps:[
      'Počet stolů a skříní rozdělte podle pater. U regálů napište, které jsou kotvené a kdo zajistí jejich rozebrání.',
      'Domluvte s recepcí vjezd, čas použití rampy a nosnost nákladního výtahu. Zapište i nejzazší čas odjezdu.',
      'Předem vyčleňte nosiče dat, archiv a zapůjčenou techniku. Dokumenty a obrazovky s údaji nefoťte.'
    ],
    tip:'Pokud část nábytku putuje do nové kanceláře, označte ji výrazně jinak než věci určené k vyklizení. Převoz na novou adresu popište samostatně.',
    related:['odvoz-nabytku','expres'], other:'firmy'
  },
  'sklepy-a-garaze': {
    title:'Vyklízení sklepů, půd a garáží', preset:{service:'cellar',size:6}, label:'Větší sklep',
    intro:'Pro odhad práce v suterénu je vedle množství věcí důležitá i cesta ven. Zjistěte, zda se dá vyjet rovnou do dvora, nebo vede jediná cesta přes dům.',
    question:'Co si ověřit ještě před otevřením kóje?',
    steps:[
      'Připravte klíče od všech společných dveří a označte správnou kóji. V chodbě mohou být i cizí věci.',
      'U půdy změřte otvor v podlaze, u sklepa šířku schodů. Pro dlouhé lyže nebo regál je důležitá i otočka u dveří.',
      'Nářadí, pneumatiky, nádoby s barvami a chemikálie vypište zvlášť. Způsob převzetí si ověřte předem.'
    ],
    tip:'U plné garáže pořiďte snímek od vrat a další ze strany, pokud se dovnitř dá bezpečně vstoupit. Připište, jestli mají zůstat police na stěnách.',
    related:['domy','odvoz-nabytku']
  },
  'odvoz-nabytku': {
    title:'Odvoz starého nábytku', preset:sofa, label:'Sedačka nebo velká skříň',
    intro:'Potřebujete vyklidit jen sedačku, skříň nebo několik kusů? V kalkulačce můžete zvolit jednotlivý kus a přidat patro i vzdálenost k autu.',
    question:'Jak poznat, kdy bude potřeba demontáž?',
    steps:[
      'Změřte nejdelší hranu a nejmenší rozměr, na který lze nábytek bezpečně zúžit. U rohové sedačky ověřte, zda se obě části oddělují.',
      'Porovnejte rozměry s dveřmi, chodbou za nimi a kabinou výtahu. Dlouhý díl se může vejít do dveří, ale za nimi se už neotočí.',
      'Popište zrcadla, skleněné výplně a ukotvení ke zdi. Domluvte, zda se nábytek bude rozebírat až na místě.'
    ],
    tip:'Jde o nábytek, který má dál sloužit na nové adrese? Uveďte místo vykládky a použijte stěhování. U odvozu k vyklizení je potřeba vyřešit i další nakládání s věcmi.',
    related:['byty','sklepy-a-garaze'], other:'nabytek'
  },
  'po-najemnicich': {
    title:'Vyklízení bytu po nájemnících', preset:flat, label:'Byt 3+kk',
    intro:'Než domluvíte odvoz, porovnejte stav bytu se seznamem předaného vybavení. U sporných věcí si nejdřív vyjasněte, kdo o nich může rozhodnout.',
    question:'Co si připravit k předání bytu?',
    steps:[
      'Zvlášť vypište vybavení, které zůstane pro další pronájem. Nezapomeňte na světla, police, garnýže a spotřebiče.',
      'Projděte také sklep, balkon a garážové stání. Číslo kóje a přístup ke společným prostorám si ověřte předem.',
      'Připište termín převzetí klíčů a další sjednanou návštěvu bytu. Mezi vyklizením a prohlídkou nechte prostor na kontrolu.'
    ],
    tip:'Pokud zůstala jen matrace a rozebraná postel, popište tyto dva kusy. Zvolením kompletního vyklízení bytu byste mohli rozsah výrazně nadhodnotit.',
    related:['odvoz-nabytku','expres','byty'], other:'z-pronajmu'
  },
  'pred-prodejem': {
    title:'Vyklízení nemovitosti před prodejem', preset:flat, label:'Byt 3+kk',
    intro:'Připravujete byt na fotografování, nebo už předáváte klíče novému majiteli? Pro oba termíny můžete potřebovat jiný rozsah vyklízení.',
    question:'Co má zůstat až do poslední prohlídky?',
    steps:[
      'Před focením si s makléřem označte kusy, které pomohou ukázat velikost pokojů. Věci z chodeb zahrňte do soupisu.',
      'U vestaveb, kuchyně a spotřebičů se řiďte dohodnutým seznamem vybavení. Uveďte, co má zůstat namontované.',
      'Při finálním předání zkontrolujte také půdu, zahradní domek a úložné prostory pod schody.'
    ],
    tip:'Zvažujete dva odvozy? Do poznámky rozdělte rozsah na první a druhou návštěvu. U každé se zvlášť projeví příjezd auta a čas na převzetí.',
    related:['domy','pozustalosti','odvoz-nabytku']
  },
  'pred-rekonstrukci': {
    title:'Vyklízení před rekonstrukcí', preset:{service:'item',size:8}, label:'Vybavení jedné místnosti',
    intro:'Před nástupem řemeslníků rozhodněte, který nábytek už nepoužijete a který se bude po opravě vracet. Každá skupina má jiný cíl.',
    question:'Co uvolnit kromě opravované místnosti?',
    steps:[
      'Projděte cestu pro materiál od vchodu až na pracoviště. Započítejte skříně a věšáky, které budou v průchodu překážet.',
      'Zapište, kdo odpojí spotřebiče a připraví vestavný nábytek. Pokud má něco zůstat na stěně, označte to.',
      'Vyřazené vybavení oddělte od stavební suti a dalších neobvyklých materiálů. Jejich převzetí a cenu ověřte zvlášť.'
    ],
    tip:'Při práci po místnostech pomůže jednoduchý seznam v pořadí, v jakém se budou předávat řemeslníkům. K první místnosti připište nejzazší termín vyklizení.',
    related:['odvoz-nabytku','byty'], other:'pri-rekonstrukci'
  },
  expres: {
    title:'Expresní vyklízení', preset:{service:'item',size:4}, label:'Několik kusů nábytku',
    intro:'Spěcháte na předání klíčů? Zavolejte a sdělte nejzazší čas vyklizení. Možnost rychlého příjezdu potvrdí firma podle kapacity a rozsahu práce.',
    question:'Co říct při prvním telefonátu?',
    steps:[
      'Začněte obcí, patrem a okamžikem, od kdy lze prostor otevřít. Uveďte pevný čas předání, pokud ho znáte.',
      'Pojmenujte největší kus a zhruba spočítejte ostatní. Pomůže fotka nejplnější místnosti a cesty k autu.',
      'Řekněte, co musí zmizet při první jízdě a co případně počká. Domluvte, kdo bude na místě rozhodovat.'
    ],
    tip:'Zobrazená kalkulace slouží k odhadu rozsahu. Předem si potvrďte čas, celkovou cenu i případné podmínky práce mimo běžnou dobu.',
    related:['po-najemnicich','byty','firmy']
  }
};
