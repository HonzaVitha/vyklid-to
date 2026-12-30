// Start with authored local situations. No generic locality × category expansion.
export const regional = {
  vyklizeni: {
    'pozustalosti-ceske-budejovice': {
      area:'ceske-budejovice', title:'Vyklízení pozůstalosti v Českých Budějovicích',
      preset:{service:'flat', size:15}, label:'Byt 3+kk',
      intro:'Pokud do Budějovic přijíždíte jen kvůli předání bytu, domluvte předem, kdo otevře dům, kdo převezme osobní věci a kdy bude přístupný sklep.',
      question:'Jak zvládnout třídění a odvoz při jedné návštěvě?',
      steps:[
        'Při návštěvě nejprve projděte zásuvky s doklady a rodinnými fotografiemi. Pokud se nemůžete sejít všichni, odložte nerozhodnuté věci zvlášť.',
        'U náměstí Přemysla Otakara II. může být pro odnos důležitější průjezd do dvora než přední vchod. Uveďte, odkud se ke vchodu skutečně přijíždí.',
        'U bytu v domě s více vchody doplňte číslo vchodu ke sklepům. K převzetí si nachystejte i klíče od spojovací chodby.'
      ],
      tip:'Pokud si rodina odváží část nábytku na jinou adresu, sepište tyto kusy odděleně. Zbytek vyfoťte až po označení věcí, které zůstanou v bytě.',
      related:['pozustalosti','pred-prodejem'], other:'byty-ceske-budejovice'
    },
    'domy-trebon': {
      area:'trebon', title:'Vyklízení domů a chalup v Třeboni',
      preset:{service:'house', size:36}, label:'Dům s 5 až 6 místnostmi',
      intro:'U chalupy s dvorem bývá odvoz z obytné části jen jednou položkou. Připočtěte obsah kůlny a půdy a upřesněte část Třeboně, kam se má přijet.',
      question:'Jak popsat příjezd k domu a vedlejším stavbám?',
      steps:[
        'U adresy ve Staré nebo Nové Hlíně doplňte správnou část obce. U rekreační stavby zkontrolujte, jestli má číslo evidenční.',
        'Pokud se do stodoly přijíždí jinudy než k obytnému domu, označte druhou bránu. Vyfoťte nejužší průjezd a popište povrch dvora.',
        'Ve vedlejších stavbách odlište nábytek od zásob dřeva, starého nářadí nebo zbytků stavebního materiálu. Uveďte, které skupiny se mají odvézt.'
      ],
      tip:'U sezónně otevřené chalupy si předem ověřte dostupnost klíčů od visacích zámků i světla na půdě. Do počtu místností započítejte jen pokoje s věcmi k odvozu.',
      related:['domy','sklepy-a-garaze'], other:'domy-trebon'
    },
    'byty-praha-vinohrady': {
      area:'praha-vinohrady', title:'Vyklízení bytů v Praze na Vinohradech',
      preset:{service:'flat', size:15}, label:'Byt 3+kk',
      intro:'Z ulice může být vidět jen přední část domu. U bytu ve druhém traktu na Vinohradech započítejte cestu přes dvůr i další schody k zadnímu vchodu.',
      question:'Který vchod a parkovací úsek uvést?',
      steps:[
        'Přidejte ulici, číslo domu a městskou část podle konkrétní adresy. U rohového domu označte stranu, kde se dá nábytek vynést.',
        'V mapě pražských parkovacích zón vyhledejte místo zamýšlené nakládky. Na místě ověřte aktuální značení i případná omezení průjezdu.',
        'Pokud výtah končí mezi patry nebo jen v předním domě, zapište zbývající schody. U sklepa uveďte, kudy vede cesta ven.'
      ],
      tip:'Pro odhad práce s velkou skříní pomůže fotka otočky schodiště i průjezdu. Pokud je nutná demontáž v bytě, domluvte ji ještě před návštěvou.',
      related:['byty','odvoz-nabytku','po-najemnicich']
    }
  },
  stehovani: {
    'byty-ceske-budejovice': {
      area:'ceske-budejovice', title:'Stěhování bytu v Českých Budějovicích',
      preset:{rooms:2}, label:'Byt se dvěma místnostmi',
      intro:'Při stěhování v rámci Českých Budějovic může být příprava obou vchodů pracnější než přejezd městem. Zkontrolujte, kde půjde nábytek naložit a vyložit.',
      question:'Jak naplánovat přesun z centra na sídliště?',
      steps:[
        'U bytu poblíž náměstí Přemysla Otakara II. zjistěte, zda se dá otevřít průjezd do dvora a kdo bude mít klíče.',
        'Při vykládce na Máji nebo na Vltavě upřesněte vchod a cestu od auta. Přidejte, jestli se ke vchodu přijíždí z jiné ulice.',
        'Změřte dveře výtahu v cílovém domě. Nábytek snesený širokým schodištěm v centru se do kabiny na nové adrese nemusí vejít.'
      ],
      tip:'Pokud se cestou vyzvedává další nábytek, přidejte zastávku před cílovou adresu. Pro převzetí od jiné osoby napište do poznámky dohodnutý čas.',
      related:['byty','z-pronajmu','mezi-mesty'], other:'pozustalosti-ceske-budejovice'
    },
    'domy-trebon': {
      area:'trebon', title:'Stěhování domu v Třeboni a okolí',
      preset:{rooms:5}, label:'Dům s pěti místnostmi',
      intro:'Při přesunu z centra Třeboně do rodinného domu v Břilicích si připravte zvlášť údaje o výjezdu ze staré adresy a o přístupu k novému domu.',
      question:'Kde může vzniknout čekání při přesunu?',
      steps:[
        'V okolí Masarykova náměstí si předem ověřte, kdy je možné přistavit auto a kudy se dostane k domu. Případná omezení proberte s řidičem.',
        'Když se v Břilicích vykládá přes zahradní bránu, doplňte příjezd z boční ulice a šířku průjezdu. Popište i případný schod na terasu.',
        'Jízdní kola, dílenské vybavení a krabice do garáže označte zvlášť. Pokud se budou skládat u jiné brány, domluvte pořadí vykládky.'
      ],
      tip:'Při zařizování chalupy přidejte rozměry schodiště do podkroví. Postel, kterou lze dovézt vcelku, může být nutné rozebrat až u cílových dveří.',
      related:['domy','nabytek','mezi-mesty'], other:'domy-trebon'
    },
    'firmy-praha-smichov': {
      area:'praha-smichov', title:'Stěhování kanceláří v Praze na Smíchově',
      preset:{rooms:2,firma:1}, label:'Dvě kanceláře',
      intro:'Stěhujete firmu ze Smíchova? Adresa pro návštěvníky nemusí vést k zásobovacímu vjezdu. Od správy objektu si vyžádejte příjezd k rampě i čas pro nakládku.',
      question:'Co ověřit u recepce a správce objektu?',
      steps:[
        'U objektu v okolí Anděla upřesněte ulici pro příjezd dodávky, limit výšky vjezdu a postup při hlášení posádky.',
        'Pokud není rampa k dispozici, ověřte zvolený úsek v mapě pražského parkování a zkontrolujte dopravní značení. Doplňte délku přesunu k výtahu.',
        'Rezervaci výtahu na nové adrese naplánujte s rezervou na přejezd Prahou. Rozdělte pracoviště podle času, od kdy mají znovu fungovat.'
      ],
      tip:'U kanceláře ve vyšším patře zkontrolujte, zda výtah obsluhuje také podlaží rampy. Čas na překládku mezi výtahy samotný počet místností nevystihuje.',
      related:['firmy','expres'], other:'firmy'
    }
  }
};
