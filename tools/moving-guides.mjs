const flat = {rooms:2};
const house = {rooms:5};
const office = {rooms:2,firma:1};
export const movingGuides = {
  byty: {
    title:'Stěhování bytů', preset:flat, label:'Byt se dvěma místnostmi',
    intro:'Zadejte počet stěhovaných místností a obě adresy. Rozdíl mezi nakládkou a vykládkou bývá největší tam, kde je jen v jednom domě použitelný výtah.',
    question:'Jak připravit odhad pro byt?',
    steps:[
      'Spočítejte místnosti se stěhovaným vybavením. Sklep a věci z balkonu uveďte zvlášť, zejména pokud mají vlastní přístup.',
      'U obou domů popište patro a výtah. Přidejte rozměry největšího kusu, pokud může být problém s průchodem.',
      'Uveďte čas převzetí nových klíčů. Když se nakládá dříve, domluvte předem, kde může naložené auto čekat.'
    ],
    tip:'Krabice označte podle místnosti v novém bytě. Na poslední dejte výraznou značku a uložte do ní věci na první večer, aby se dala snadno najít.',
    related:['nabytek','z-pronajmu','byty-ceske-budejovice']
  },
  domy: {
    title:'Stěhování rodinných domů', preset:house, label:'Dům s pěti místnostmi',
    intro:'U domu si vedle pokojů projděte i dílnu, půdu a zahradní domek. U nářadí nebo rozměrného vybavení může o volbě auta rozhodnout jediný kus.',
    question:'Co připravit, než přijede stěhovací auto?',
    steps:[
      'Sepište objemné věci mimo obytnou část. U ponku, trezoru nebo kamen uveďte i přibližnou hmotnost, pokud ji znáte.',
      'Ověřte průjezd bránou u obou domů. Při úzkém vjezdu popište cestu od místa, kde lze bezpečně zastavit.',
      'Na plánku nového domu očíslujte místnosti a stejná čísla dejte na nábytek. U skříní si domluvte rozebrání a montáž.'
    ],
    tip:'Pokud se bude jezdit vícekrát, naplánujte první jízdu podle toho, co musí být v novém domě použitelné večer. Postel a její spojovací materiál patří k sobě.',
    related:['domy-trebon','mezi-mesty','nabytek']
  },
  firmy: {
    title:'Stěhování firem a kanceláří', preset:office, label:'Dvě kanceláře',
    intro:'Přesun kanceláře plánujte podle pracovišť, která budete potřebovat zprovoznit jako první. Součástí odhadu je trasa, počet místností i přístup na obou adresách.',
    question:'Jak omezit prostoje při stěhování firmy?',
    steps:[
      'Sestavte seznam pracovišť po odděleních. U nábytku rozlište běžné stoly, velké zasedací stoly a kotvené skříně.',
      'Na obou adresách si potvrďte rezervaci rampy a výtahu. Zjistěte, jaké údaje o autě potřebuje recepce předem.',
      'Určete, kdo převezme servery, citlivé dokumenty a přístupové karty. Vybavení označte cílovým patrem a číslem kanceláře.'
    ],
    tip:'U velkého provozu je počet kanceláří jen výchozí údaj. Připojte snímky vybavení bez osobních údajů, soupis rozměrných kusů a případné požadavky na práci po etapách.',
    related:['firmy-praha-smichov','mezi-mesty','expres'], other:'firmy'
  },
  nabytek: {
    title:'Stěhování nábytku a jednotlivých kusů', preset:{rooms:1}, label:'Jedna místnost',
    intro:'Při převozu skříně nebo sedačky rozhodují rozměry a přístup na obou adresách. Pro jeden kus slouží odhad za místnost jen jako vodítko. Přesnější nabídku si vyžádejte podle fotek.',
    question:'Které rozměry mají při převozu význam?',
    steps:[
      'Změřte nábytek včetně nohou, madel a přesahujících částí. U rozložitelného kusu uveďte délku největšího dílu.',
      'Na obou místech zkontrolujte nejužší dveře, rozměry výtahu a prostor pro otočení na podestě.',
      'Zapište, které části musí zůstat pohromadě. Šrouby z každého kusu dejte do samostatného označeného sáčku.'
    ],
    tip:'U klavíru, akvária nebo trezoru připojte přibližnou hmotnost a fotku celé přístupové cesty. Firma musí před přijetím ověřit, zda má vhodné vybavení.',
    related:['byty','domy'], other:'odvoz-nabytku'
  },
  'z-pronajmu': {
    title:'Stěhování z pronajatého bytu', preset:flat, label:'Dvě místnosti',
    intro:'Předání původního bytu a převzetí nového často vycházejí na stejný den. Porovnejte oba časy dřív, než zvolíte začátek stěhování.',
    question:'Co když se termíny předání překrývají?',
    steps:[
      'Ověřte, kdy získáte přístup do nového domu a zda je od té doby použitelný i výtah.',
      'Označte nábytek majitele, který musí zůstat. U vlastních polic si předem rozmyslete, kdo je sejme.',
      'Pokud potřebujete část věcí složit jinde, přidejte zastávku v pořadí jízdy. Uveďte, kdo tam převezme krabice.'
    ],
    tip:'Klíče od schránky, sklepa a garáže převážejte zvlášť. Před odjezdem projděte úložné prostory a nechte si rezervu na odečty měřidel.',
    related:['byty','expres'], other:'po-najemnicich'
  },
  'pri-rekonstrukci': {
    title:'Stěhování při rekonstrukci', preset:{rooms:1}, label:'Jedna místnost',
    intro:'Potřebujete na několik týdnů uvolnit pokoj nebo celý byt? Rozdělte věci podle toho, co se přesune vedle a co odjede na jinou adresu.',
    question:'Jak naplánovat návrat nábytku?',
    steps:[
      'Vyznačte cestu pro řemeslníky. Vybavení dočasně uložené v bytě nesmí zablokovat přístup k opravovaným částem.',
      'Připravte adresu dočasného uložení a ověřte, kdy bude dostupná. Pokud potřebujete zajistit i úložný prostor, napište to do poznámky.',
      'U návratu uveďte předpokládaný termín a možnost jeho posunu. Obě jízdy si nechte nacenit samostatně.'
    ],
    tip:'U polic vyfoťte původní rozmístění a na zadní stranu poznamenejte pořadí dílů. Označení jednotlivých sad zjednoduší montáž po dokončení prací.',
    related:['nabytek','byty'], other:'pred-rekonstrukci'
  },
  'mezi-mesty': {
    title:'Stěhování mezi městy', preset:{rooms:3}, label:'Tři místnosti',
    intro:'U delší trasy ovlivní cenu hlavně počet jízd a doba na cestě. V kalkulačce vyberte výchozí i cílovou adresu a případné zastávky.',
    question:'Jak omezit riziko druhé cesty?',
    steps:[
      'Po zabalení přepočítejte krabice a přidejte věci z méně viditelných prostor. Nezapomeňte na kola a vybavení z půdy.',
      'Připište délku největších dílů a to, které kusy nelze skládat na sebe. Podle toho si s firmou potvrďte kapacitu auta.',
      'Pro každou zastávku uveďte, kolik věcí se zde naloží či vyloží. Poslední vyzvednutí naplánujte s rezervou na dojezd.'
    ],
    tip:'Při cestě z jižních Čech do Prahy si ještě před odjezdem ověřte, kdo bude u cílového domu a kde lze vyložit. Příjezd do ulice nemusí znamenat přístup ke vchodu.',
    related:['domy','firmy','byty-ceske-budejovice']
  },
  expres: {
    title:'Expresní stěhování', preset:{rooms:1}, label:'Jedna místnost',
    intro:'Když zbývá málo času, zavolejte s oběma adresami a nejzazším časem vykládky. Volné auto, posádku a cenu musí firma nejdřív potvrdit.',
    question:'Co udělat během čekání na potvrzení?',
    steps:[
      'Rozdělte věci na zabalené a ty, které vyžadují práci na místě. Připište, jestli potřebujete dodat obaly.',
      'Zjistěte, zda se největší kus vejde do výtahu. Pořiďte snímek nábytku a schodů bez zachycení osob.',
      'Připravte klíče a zajistěte, aby někdo mohl otevřít cílový byt i při změně času příjezdu.'
    ],
    tip:'Pokud lze část nábytku převézt později, určete přednostní kusy. Při domluvě si ověřte, zda cenová nabídka počítá s jednou návštěvou nebo s více jízdami.',
    related:['z-pronajmu','nabytek','byty']
  }
};
