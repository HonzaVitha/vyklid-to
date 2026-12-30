# Zvládnem.to

## Aktuální provoz k 30. 12. 2026

Rozcestník předává ověřenou lokalitu a volby vybrané služby. Obecné vyklízení začíná bytem, výslovná volba jednoho kusu má přednost. Po sestavení spusť také `node tools/calculator-metrics-test.mjs` pro kontrolu souhlasu a prvního kroku bez odeslání poptávky.

Testy označ vždy velkým TEST a používej vyhrazeného TEST partnera. Při nabídce i převzetí se ověřuje oddělení od ostrých zakázek. Pouze příjem nové poptávky rozlišuje běžný text jako „test výtahu“ od označení simulace. Starší nejednoznačné případy ověř ručně. Záznamy ani potvrzené provize se zpětně nepřepisují.

[Zvládnem.to](https://zvladnem.to/) je rozcestník. Živé kalkulačky mají samostatné adresy [Vyklízení](https://vyklizeni.zvladnem.to/) a [Stěhování](https://stehovani.zvladnem.to/stehovani). Anglické verze jsou pod `/en/`. Web přijímá nezávazné poptávky z celé ČR se zaměřením na Prahu a jižní Čechy. Cenu, termín a možnost realizace potvrzujeme jednotlivě. Zákazník uzavírá smlouvu přímo s realizátorem.

Ostrý Worker povoluje indexaci schválených stránek přes `backend/seo.mjs`. Každý ze tří hostů má vlastní `robots.txt` a `/sitemap.xml`. Skutečné zařazení do výsledků vyhledávání ověřujte zvlášť. Náhledy, interní stránky a API zachovávají `noindex`. GitHub Pages slouží jako historický vstup. Zákaznické odkazy přesměruje `hosting.js` na správnou hlavní nebo servisní doménu.

Každá servisní mapa má 240 adres včetně lokalit ve středních Čechách. S pěti adresami rozcestníku jde o 485 adres.

### Provozní kontroly v této verzi

- Workflow `preproduction-monitor.yml` má historický název souboru. Každých šest hodin kontroluje živé CZ/EN stránky, ochranu správy, plánovač a stav fronty v cílové D1 přes `tools/live-ops-check.mjs`. Skript používá jen čtecí dotazy. Starší `preprod-ops-check.mjs --batch` zůstává pro oddělené testy.
- Zpožděnou poštu zkontrolujte v [Provozu a měření](https://zvladnem.to/staff#operations). Hodinová úloha zkouší připravené zásilky znovu. Nejasný výsledek starší 23 hodin vyžaduje kontrolu. Záznam poskytovatele sám nepotvrzuje doručení do schránky.
- [Ke kontrole](https://zvladnem.to/staff#review) obsahuje zadržené poptávky. Správce dostane stručné upozornění bez zákaznických údajů. E-maily k poptávce se odešlou až po uvolnění. Obnova relace po dvou hodinách dodržuje původní ochrannou prodlevu.
- Hodinový úklid odstraní z D1 fotky po 30 dnech od přijetí a prošlé relace. Poptávky zůstanou uložené. Lhůta fotek platí i pro karanténu. U neodeslané přílohy zůstane záznam ke kontrole, prošlé fotky už nelze odeslat. E-mailové kopie podléhají samostatné správě. Bez nové migrace.
- U skutečného partnera je před schválením potřeba aktivovat účet a doložit datum přijetí smlouvy. Změna IČO nebo e-mailu vyžaduje novou aktivaci i schválení. TEST data zůstávají oddělená.
- Běžná cena vyklízení bytu či domu vychází z vyšší částky při porovnání položek s objemovým tarifem včetně přístupu. Zůstává v platnosti sjednané minimum. V administraci se zadává běžná sazba před slevou. Starší revize přečte `readStoredPricing` bez přepisu. Aktuální kalkulačky používají `GET /api/pricing?v=2`, starší otevřené záložky mají původní formát na `GET /api/pricing`. Poukaz se odečte jednou z běžné dohodnuté ceny. Kód z e-mailu vyžaduje potvrzení odkazu pro tutéž službu a adresu. Marketing je volitelný.
- Adresy se hledají místně po zadání nejméně tří znaků. Výpočet trasy stahuje potřebná pásma silniční sítě, případně celou síť. Při výpadku zůstává ruční zadání kilometrů.

První aktivace v `tools/live-calcs-deploy.mjs` vyžaduje soukromou obnovu a zkoušku na kopii. Tento postup s označením `[photos-30d]` nastaví v produkčním Workeru `PHOTO_RETENTION_MODE=expire-30d`. Další nasazení hodnotu zachovají. Náhledy jen počítají. Nouzové pozastavení umožňuje `PHOTO_RETENTION_MODE=audit`. Po nasazení zkontrolujte `photo_retention_days` na `/api/health` a při dalším celohodinovém běhu souhrn `photo_retention`.

## Stav a přejímka

- Jediný [živý projektový plán F1–F5](https://chatgpt.com/space/page_f75f0de85a6c819181927e8593123f6c); pravidla pro pokračování agentů jsou v [AGENTS.md](AGENTS.md). Jan 11.12.2026 změnil pořadí: F1 Perfektní web a spuštění (včetně SEO, měření, právní a provozní přípravy), F2 Reklama a sběr poptávek, F3 Realizace zakázek a ekonomika, F4 Administrace a automatizace, F5 Další služby a regiony. Nová F1 není dokončená; dřívější přejímky základů a příjmu jsou její dílčí výsledky.
- Nabídka: stěhování a vyklízení. Na webu, v přehledu lokalit a veřejném katalogu jsou jen tyto dvě služby. Dodavatelé a smluvní provoz se řeší podle potvrzených poptávek, nejsou podmínkou spuštění příjmu.
- Původní `workers.dev` patří předprodukci. Pro zákaznické přejímky používejte výše uvedené vlastní domény, testovací režim `?qa=1` a označení TEST. Starší datované záznamy níže popisují vždy tehdejší stav.
- Přejímka 11.12.2026: 10/10 skutečných UI odeslání, 10/10 v D1, 10/10 operátorských e-mailů a 10/10 zákaznických poděkování ověřeno ve schránce.
- Přejímka 26.12.2026: první sada 5+5 skutečných UI poptávek, 10/10 v D1 a 20/20 zpráv ve schránce; jedna legitimní poptávka ručně uvolněna z karantény. Další [automatická UI přejímka](https://github.com/HonzaVitha/vyklid-to/actions/runs/51994035915): 10/10 clear, D1 10/10, Gmail 20/20, dvě doručené soukromé fotografie, CZ/EN a mobil/desktop. Automatické nasazení ověřeno.
- Aktuální důkazy a zbývající kroky: [docs/preproduction.md](docs/preproduction.md).
- Hotovo znamená: 5 stěhování + 5 vyklízení odeslaných skutečnými formuláři, uložených v D1 a ověřených ve schránce provozovatele. Samotné unit testy nebo stav poskytovatele e-mailů tuto přejímku nenahrazují.

## Stack a spuštění

Statické HTML/CSS/JavaScript moduly, Cloudflare Workers + Assets, SQLite v Cloudflare D1, Cloudflare Turnstile a Resend. Bez aplikačního frameworku, Dockeru nebo databázového serveru. Node >=22.19.0 (CI: 24), Wrangler 4.173.1. Veřejný formulář nevyžaduje účet; základy portálů používají Cloudflare Access a serverové role, ve veřejné předprodukci jsou vypnuté.

```sh
npm ci
npm test
npm run check
npm run dev
```

`npm run check` sestaví veřejné soubory a provede zkušební build Workeru. Samostatný lint ani TypeScript projekt nepoužívá. Pro funkční lokální databázi použijte soukromou konfiguraci dle [postupu nasazení](docs/preproduction.md), poté `npx wrangler d1 migrations apply DB --local --config backend/wrangler.jsonc`. Ukázková konfigurace je úmyslně vypnutá a neobsahuje skutečné přístupy.

## Soubory

- `index.html`, `calculator.js`: původní vzhled a kalkulačka vyklízení.
- `hosting.js`: převádí původní GitHub Pages testovací adresu na funkční Worker se zachováním stránky a parametrů.
- `stehovani.html`, `intake.js`, `intake.css`: zákaznický postup, kontakty, termín, ochrana před spamem a skutečné odeslání obou formulářů.
- `pricing.js`: společný výpočet frontend/backend. Vzdálenost u stěhování není povinná; bez ní je cena výslovně bez dopravy.
- `privacy.html`, `consent.js`, `consent.css`: informace správce, ovládání soukromí a výchozí zákaz nepovinného měření; nepovinné souhrnné měření pouze po souhlasu; žádné externí měřicí skripty.
- `jak-to-funguje.html`: průběh poptávky, role realizátora, příprava zákazníka a kontakt, CZ/EN.
- `agent-info.json`: pravdivý katalog služeb, vstupů a předprodukčních omezení. Odkaz `rel="describedby"` v HTML `<head>` CZ/EN stránek; na přání Jana není součástí viditelného zákaznického obsahu.
- `translations.js`, `i18n.js`, `tools/english.mjs`: společný slovník a staticky generované anglické stránky; stejné výpočty a identifikátory formulářů, zákaznický e-mail ve zvoleném jazyce.
- `backend/worker.mjs`, `backend/notifications.mjs`: veřejné API, trvalé uložení a e-mailová fronta.
- `backend/migrations/`: postupné migrace. Historické tabulky zůstávají zachované; rozpracovaný partnerský model používá `partner_jobs`.
- `backend/portal.mjs`, `admin.html`, `partner.html`: dřívější demo portál; skutečné chráněné rozhraní je v `backend/staff-ui.mjs`, mimo veřejné assets. Otevření vyžaduje správně nakonfigurované Access a serverové role.
- `assets/`: původní ilustrační fotografie a písma poskytovaná místně; licence písem jsou přiložené.
- `lokalni/`: historické místní šablony. Aktuální veřejné stránky vytváří sestavení podle schváleného seznamu oblastí.
- `tools/build.mjs`: veřejný build podle explicitního seznamu; nikdy nekopíruje celý repozitář.

## Pravidla fungování

Cena i termín jsou nezávazné a potvrzují se individuálně. Žádné tvrzení o volné kapacitě, falešné recenze ani reference. Kontakty se požadují až po kalkulaci. Úklid, zahrady a samostatný odvoz odpadu se zatím nepublikují; historické zdrojové stránky se uchovávají pro pozdější využití.

Každá přijatá poptávka má UUID a ve stejné databázové transakci vznikají potřebné e-mailové notifikace. Opakování téhož odeslání vrací stejné číslo; stejné údaje z jiné karty se během 15 minut slučují. Výpadek Resendu nebrání přijetí, pokud je konfigurace služby přítomná. Nejisté doručení po vypršení idempotentního okna vyžaduje dohledání v Resendu; záznam zůstává v D1.

Dodavatelům se zpočátku neúčtují vstupní poplatky ani kredit; provize se fakturuje po dokončené zakázce. Případný kredit po 3–4 úspěšných zakázkách je budoucí možnost, nikoli nově vyvinutá funkce.

Jan 11.12.2026 potvrdil přímou smlouvu zákazníka s dodavatelem a roli Zvládnem.to jako zprostředkovatele. Minimum a provize se sjednávají individuálně před každou zakázkou podle nákladů a marže. Potvrzení dodavatelé zatím nejsou; uvedené regiony jsou plánované, skutečné pokrytí se musí doložit před ostrým spuštěním. Právní kontrola smluv a pravidel patří do nové F1.

## Rozhodnutí

- 10.–11. 12. 2026: zachovat původní statický frontend; pro příjem poptávek využít již rozpracovaný Worker/D1/Resend. Důvod: GitHub Pages nemůže sám obsloužit serverové ukládání a tajné přístupy.
- Samostatné předprodukční resources a vypnuté portály. Databáze je společným základem budoucích tří rozhraní; strukturované API je připravené k dalšímu rozšíření. MCP konektor nyní není implementovaný.
- Neaktivovat sledovací skripty ani sběr reklamních identifikátorů bez skutečné konfigurace účtů a odpovídajícího výběru souhlasu. Událost `generate_lead` vzniká až po potvrzeném novém uložení a nese UUID, nikoli kontakt.

- 11.12.2026: stránka stěhování má vlastní přístupnou ilustraci dodávky a nákladního vozu, příklad orientační ceny a krátké hodnocení s odkazem na veřejný profil. Osobní zkušenost uváděná od roku 2005 je na stránce odlišena od evidence podnikání pod IČO 88542190 od roku 2012. EN úvod opraven a nasazen na předprodukci; přesné důkazy a omezení jsou v [docs/preproduction.md](docs/preproduction.md). Aktuální F1.3 přejímka je vedena v živém plánu.

- 26.12.2026: Jan potvrdil pořadí **nejdříve dokončit a přejmout web na předprodukci, teprve poté koupit nebo obnovit doménu**. DNS, platby a indexace čekají na výslovné schválení. Předprodukční změny jsou verzované, nikoli automaticky nasazené.

- 26.12.2026: Jan požádal o použití originálních log ze složky Google Disku „Zvládnem.to – loga“. Stránka vyklízení používá `assets/vyklizeni-zvladnem-to.svg`, stěhování `assets/stehovani-zvladnem-to.svg`. Zachovat originální proporce i zeleno-terakotové barvy a přístupný popis v CZ/EN. Worker se nasazuje samostatně.

- 26.12.2026: po zjištění klientské chyby Turnstile 600010 připraveno bezpečné ruční zopakování ověření bez ztráty vyplněného formuláře a bez vypnutí ochrany. Přidán izolovaný regresní test 5+5 poptávek s kontrolou 20 simulovaných notifikací. Příčina zamítnutí výzvy Cloudflare ani skutečné nové doručení zatím nejsou ověřené; nasazení a živá přejímka čekají na přístup k hostingu. Viz [provozní postup](docs/preproduction.md).

- 26.12.2026: Jan schválil vlastní serverovou ochranu bez povinného Turnstile. Pilotní režim `guard` má neprůhlednou jednorázovou relaci, limity, kontrolu obsahu, deduplikaci a karanténu; podezřelé záznamy bez e-mailů a dodavatelů do ručního schválení. Vyžaduje novou aditivní migraci, vlastní Cloudflare secret, kontrolu karantény a živou přejímku 5+5. Dosavadní režim `turnstile` zůstává pro rollback; nedovolujeme nechráněný režim. [Postup a omezení](docs/preproduction.md). Nasazení nepředstírat bez ověření.

- 26.12.2026: Jan schválil automatické nasazení z GitHub Actions výhradně na předprodukční Worker po úspěšných testech a výslovném nastavení proměnné `VYRESIME_PREPROD_DEPLOY=true`. Vlastník musí jednorázově uložit vyhrazený Cloudflare token a ID účtu do environment secrets `vyresime-preproduction`; postup a omezení v [docs/preproduction.md](docs/preproduction.md). Bez autorizace je deploy neaktivní, skutečné 5+5 UI/Gmail testy zůstávají otevřené.


## 26. 12. 2026 – oddělená kopie na nový účet Cloudflare

Jan schválil převod pouze Zvládnem.to na nový účet Cloudflare (workers.dev subdoména `vithahonza`). Advitha není součástí tohoto převodu. Původní předprodukční Worker a D1 zůstávají v provozu. Jednorázový workflow `.github/workflows/cloudflare-staged-copy.yml` z přesné hlavní větve ověří oprávnění a prázdný cíl, soukromě exportuje D1 do dočasného runneru, ověří obnovitelnost, importuje do nově vytvořené D1 a ověří shodu schématu, počtů řádků a migrací. Žádné exporty v Gitu, artefaktech ani logu. Cílová kopie má vypnutý příjem, plánované odesílání mailů, analytiku, fotky a portál; noindex. Žádný přenos tajných hodnot ze zdrojového Workeru, ostrá doména ani změna DNS. Zatím jde o snapshot, nikoli přepnutí provozu. Nový odesílací klíč, ověření mailů, případná změna snapshotu od doby exportu a přejímka 5+5 skutečných UI TEST poptávek jsou podmínky dokončení migrace. Při částečném selhání nepřepisovat existující cílové zdroje, nejprve je ověřit. Úlohu lze spustit ručně pouze po zadání `staged-copy-261226` nebo prvním explicitně označeným merge commitem. GitHub environment `vyresime-preproduction` má oddělený cílový secret `CLOUDFLARE_MIGRATION_API_TOKEN`; původní dva secrets zůstávají beze změny. Token má 90denní platnost; po přejímce zúžit jeho scope na skutečně vytvořené zdroje.


- 26.12.2026: Jan schválil v zákaznickém textu stěhování pouze větu „Zkušenosti se stěhováním máme už od roku 2012.“ a její anglický překlad; hodnocení, veřejné odkazy a zákonné identifikační údaje v patičce zachovány. Dřívější formulace s rokem 2005 je historická a již se na této stránce nepoužívá.


## Fotografické nacenění (pilot, 27. 12. 2026)

- Obě zákaznické kalkulačky mohou po samostatném souhlasu použít nejvýše deset zmenšených fotografií různých věcí. Cloudflare Workers AI (Moondream 3.1) navrhne rozmezí viditelného objemu, nikoli cenu. Návrh zaokrouhlujeme na existující podporovaný kalkulační rozsah, zákazník jej potvrdí nebo upraví a doplní přístup a trasu. Z prostředků AI neodvozujeme skryté věci, závaznou cenu, volnou kapacitu ani provizi.
- Skutečná cena se nadále počítá na serveru stávající verzí ceníku. Podepsaný původní odhad je po odeslání s původními fotografiemi uložen v existujícím `scope_json`, zobrazen v administraci a zmíněn v notifikacích. Analýza samotná poptávku nevytvoří; při chybě zůstává ruční kalkulačka.
- **Výchozí stav vypnuto.** Pro izolovaný pilot je potřeba na schváleném Workeru binding `AI` (Wrangler `"ai":{"binding":"AI"}`), `PHOTO_ESTIMATE_ENABLED="true"`, DB a stávající ochrana guard. Při zapnutém příjmu vyžaduje rovněž `PHOTOS_ENABLED="true"`. Běžný deploy nové bindingy nepřidává; jeho stávající ochrana zastaví nečekanou změnu konfigurace. Před zapnutím ověřit model, dostupný rozpočet, podmínky zpracování fotografií a provést pilot se syntetickými nebo vlastními TEST fotografiemi. Službu nelze označit za přijatou na základě simulovaného modelu. Po dosažení limitu (4 analýzy/IP/h, 12 celkem/h, 30 celkem/den a nejvýše 60 snímků/den) je dostupná ruční kalkulačka. Vypnutí flagu obnoví standardní cestu.
- Testy: `npm test`, `npm run check`, `node tools/photo-browser-test.mjs` (Playwright; izolované SQLite, simulace inference a e-mailů; žádné skutečné poptávky). Historický AI pilot pozastaven; nyní samostatná izolovaná přejímka bez modelu. Produkční přejímka D1 a doručení až po výslovném souhlasu.

- Rozšíření 27. 12. 2026: 10 fotografií v každé službě, i postupným přidáváním. Migrace `0105_ten_private_photos.sql` kopíruje data do tabulky s rozšířeným omezením pořadí a zachovává vazby. Není schválena k automatickému použití; ověřit obnovu a počty soukromých příloh před a po migraci v izolované D1, teprve poté nasadit kód. Při překryvu záběrů použít ruční kalkulačku s přílohami, nikoli součet AI.

**Aktuální rozhodnutí Jan 27. 12. 2026: pouze sběr fotek, ruční nacenění.** Automatický AI pilot se odkládá, binding ani placený upgrade nezapínat. Zákazník může zvolit individuální nabídku podle fotografií (1–10 snímků, povinný e-mail, kontakt a místo/přístup/termín), bez volby množství a bez zobrazené ceny. Provozovatel obdrží označenou poptávku s neveřejnými přílohami; zákazník pouze potvrzení přijetí bez ceny a bez příloh. V DB `quote_mode=manual_photos`, `pricing_version=manual-photo-v1`; 0/0 jsou interní technické hodnoty čekajícího nacenění, portál je vrací jako null. Jan a asistent cenu připravují spolu z fotografií a dalších údajů a e-mail nabídky odešlou až po Janově schválení. Žádné automatické nacenění, nabídky, zakázky ani provize. Zachovat stávající běžnou kalkulačku. Pro 10 příloh platí schvalovaná migrace 0105 a reálná izolovaná přejímka.

## Podrobné měření a týdenní vyhodnocení (29. 12. 2026)

Připravená verze v3: vlastní souhrny a doporučení v chráněné sekci Provoz a měření, nové potvrzení souhlasu, QA = `?qa=1` (vždy také označte jméno/poznámku TEST nebo REG). Migrace `0102_behavior_metrics.sql` je aditivní; nasadit pouze na ověřený cíl po kontrole zálohy/testu a poté výslovně nastavit `METRICS_DETAIL_ENABLED=true`. Jinak v2 zůstává beze změny. Týdenní report je soukromý, generovaný v pondělí pravidly bez AI; údaje o zakázkách jsou agregáty nezávislé na souhlasu. Není to relace ani přesný konverzní funnel. Žádné externí skripty, reklamy ani automatické produkční změny; připojení Search Console a přejímka admin přístupu jsou samostatné kroky.

### Historická přejímka měření dne 29. 12. 2026
Authorized live deployment is restricted to the exact existing Zvládnem.to Worker/D1 and explicit merge marker [live-analytics-291226]. Preflight verifies the active version, original bindings, health, noindex, no existing cron, migration history and D1 Time Travel. Only additive 0102, opt-in v3 metrics and hourly report-only cron are introduced; no AI photo estimate, advertisements, DNS, access or mail changes. Rollback restores the prior version and empty trigger configuration without reverting customer records. A report can be created idempotently and verified by the authorized admin in /staff#operations; the hourly trigger catches up the most recent complete Prague week and performs no legacy mail/retention tasks. Current-week TEST summaries remain separate. CI browser smoke tests use ?qa=1, two marked operator-addressed TEST submissions and reject-consent journeys, never real orders or supplier assignment.

## F2 – lead kampaně (přípravná větev)

27. 12. 2026 Jan schválil přípravu dvou servisních kampaní s prvním popupem a jednorázovým 10% poukazem, platným 14 dní. [Kampaně CZ/EN a realizační plán](docs/lead-campaigns.md), [šablony a izolovaná pravidla](backend/lead-campaigns.mjs) a automatické testy jsou připravené. Nejsou napojené do veřejného webu ani odesílání. Další krok: schválit skutečný ceník/podmínky, soukromí, odesílatele a izolované D1/API/outbox napojení, potom ověřit TEST 5+5, doručení a teprve následně schválit aktivaci F2.


### Správa e-mailových kampaní (27. 12. 2026)

Připraveny dvě chráněné záložky `/staff`: adresář e-mailů z poptávek a budoucího sběru zájemců (deduplikace, filtry, stav souhlasu, globální blokace marketingu) a koncepty kampaní (CZ/EN, tvorba, úprava, náhled, dny, revize, pozastavení). Aditivní migrace `0103_email_marketing_admin.sql` zatím neaplikována. Lokálně 79/79 testů. Bez veřejného popupu a automatické rozesílky. Přejímka a zbývající napojení viz [lead kampaně](docs/lead-campaigns.md).

## 29. 12. 2026 – poukaz za e-mail, autorizované nasazení
Integrace původní větve kampaní s aktuální analytikou: CZ/EN 10% poukaz na jednu první způsobilou zakázku, 14 dní, vyžádaný transakční e-mail (Resend), jednorázová guard relace, omezený a idempotentní outbox, potvrzení držitelem kódu, serverové uplatnění v poptávce a výpočet 90 % z běžné dohodnuté ceny při ručním vytvoření zakázky. Běžný ceník se nemění; žádná umělá referenční sleva. Oddělený nezaškrtnutý marketingový souhlas, odvolání, chráněná administrace kontaktů a konceptů, TEST oddělené od publika. Automatické obchodní připomínky dnů 2/4/7/13 zůstávají pozastavené; posílá se pouze vyžádaný poukaz. Nasazení výhradně z přesného otestovaného main s [live-vouchers-291226], aditivní 0103, stávající D1, zajištěná obnovitelnost, zachování hourly report cron, noindex a původních bindingů. Ověřit skutečnou schránku po dvou živých UI TEST zprávách. Starý předprodukční Worker tímto markerem nemigrovat. Viz docs/lead-campaigns.md.

### Navazující marketing (29. 12. 2026)
Čtyři výchozí CZ/EN kampaně mají samostatný flag `LEAD_CAMPAIGNS_ENABLED` a využívají stávající hodinový cron; pouze držitelé poukazu s potvrzeným marketingovým souhlasem, nikdy TEST ani historické poptávky bez souhlasu. Admin `/staff` může pozastavit výchozí varianty a vidí souhrn fronty, přijetí poskytovatelem a poslední hodinový běh. Migrace 0104, izolované přejímky a postup [docs/lead-campaigns.md](docs/lead-campaigns.md). Vlastní koncepty ani transakční poukaz nejsou součástí tohoto odesílače.


29.12.2026: Google OAuth je v Cloudflare Access nastaven jako jediná přihlašovací metoda existujícího chráněného portálu `/staff`; autentizace poskytovatele a databázová role ověřeny, skutečné otevření portálu zatím vrací 401. Oprava respektuje podepsaný aplikační token také z `CF_Authorization` pouze při chybějící assertion hlavičce, se stejnými podpisovými, časovými, audience, issuer a databázovými kontrolami. Dokončení vyžaduje CI, omezené nasazení bez změn rolí či migrací a skutečnou Google přejímku portálu.


## 29. 12. 2026 – kompaktní pracovní seznam /staff

Poptávky mají samostatný obchodní stav uložený ve stávajícím `inquiries.status`: nová, kontaktován zákazník, nabídka odeslána, čeká na odpověď, bez odpovědi, nezískaná, zrušená. Uzavřené lze znovu otevřít; převod na zakázku vyžaduje jasné potvrzení ceny a provize a je idempotentní. Zakázka zobrazuje skutečně přiděleného dodavatele a zvlášť otevřené nabídky. Převzetí a dokončení může zapsat správce jen s dokladem ověřeného skutečného kroku; potvrzení zákazníkem nadále zakládá pouze podklad provize, ne platbu. Archivace pouze dokončeného záznamu. Oprávnění, karanténa, poukaz, zákaznický web a TEST oddělení beze změny. Bez migrací; ověřovat izolovaným TEST řetězcem a mobilním prohlížečem. Stav ostré přejímky evidovat v jediném živém plánu.

**Administrace – kompaktní přehled:** v /staff je adresa na kartě, podrobnosti a změny stavu uvnitř; ke kontrole znamená ochranu před spamem. Nová zakázka z UI má dočasně nulovou provizi; existující evidence zůstává beze změny. TEST nabídky nepatří skutečným dodavatelům. Provozní a marketingové sekce mají stručné ukazatele a rozbalitelné podrobnosti. Bez migrací a bez změn OAuth, příjmu a rozesílání.

Poptávky i zakázky v `/staff` jsou skutečná tabulka: jeden 44px vysoký řádek na záznam, sloupce Jméno, Služba, Odhad/dohodnutá cena, Odkud/adresa, Kam, Dodavatel u zakázek, Změnit stav/detail, Stav (Nová červeně), Štítky (TEST). Vyklízení bez cíle má prázdný cíl; úzké telefony tabulku posouvají vodorovně, sloupce se neskrývají. Kliknutí kamkoli na řádek otevře podrobnosti a změny stavu včetně plných údajů, bez změny oprávnění. CI přejímka ověřuje šířky 320–1280 px, tabulku, plný detail i změny stavů.

### Přehled leadů
`/staff#leads` — pouze admin, 7/30/90 dní, oba druhy služby, graf získání, stav poukazu a navázané zakázky, poslední kontakty a průchod do adresáře. Bez nové migrace, bez změny přihlášení či rozesílek. Metodika a TEST oddělení v [docs/lead-campaigns.md](docs/lead-campaigns.md).

### P0 – bezpečný kandidát pro 10 fotografií (29. 12. 2026)

- Kandidát PR #34 přenesený nad main d17fe74; migrační číslo 0105 (0102 je již měření, 0103–0104 lead kampaně). Nikdy nepřidávat 0105 do automatického allowlistu aditivních migrací; jde o přestavbu tabulky. Před schválením ověřit úplné CI a izolovanou obnovu D1 se stejnou historií 0102–0104, počet a obsah příloh, FK, outbox a bezpečný rollback kódu. Zkontrolovat aktuální main a případné novější migrace znovu.
- Nasazovat výhradně v samostatném schváleném okně: soukromá obnovitelná záloha/Time Travel, izolovaně validovaná 0105 před kódem (nikoli automatickým deployem), zachovat existující OAuth/role, voucher/marketing, cron, ochranu, souhlasy a všechny bindingy; AI flag false a bez nového AI bindingu. Žádné skutečné poptávky ani e-maily při tomto auditu. CI pro feature větev není produkční přejímka.
- Ruční nabídka: operátor dostane přílohy; společné nacenění s Janem; zákazníkovi potvrzení bez ceny, individuální e-mail až po Janově schválení. Poukaz platí z běžné dohodnuté ceny; nevytvářet zakázku před potvrzením. 
- ODDĚLENÝ NÁVAZNÝ KROK, až po skutečné OAuth přejímce: admin-only endpoint pro jednotlivou přílohu navázanou na UUID poptávky, autorizace při každém požadavku, 401/403/404 pro anonym/partner/cizí ID, no-store, Content-Type image/jpeg, nosniff, žádné veřejné URL ani obsah v logu/listingu; náhledy v detailu /staff. Poté izolovaný test 29/30/31 dní a ověřená produkční evidence výmazu; současný hodinový cron reportu zálohy fotografií nemaže. Nepřidávat do tohoto PR endpoint ani mazání, neaktivovat starý cron. Prověřit výjimky pro nedoručený outbox, e-mailové kopie a retenční politiku před samostatným schválením.

### 29.12.2026 – schválené řízené nasazení ruční foto-poptávky
Jan výslovně schválil ostrou migraci 0105 a nasazení pouze po ověřené soukromé záloze a její obnově v izolaci. Marker [live-photos-291226] je pouze pro tuto přejímku z přesného main po úplné CI. Nový workflow v jednom serializovaném okně vyžaduje aktivní SEO, existující flagy a přesně jedinou čekající migraci. Před jakýmkoli zápisem exportuje skutečnou produkční D1 do neveřejného dočasného runneru, ověří obnovu v SQLite, historii, integritu/FK a shodu hashů i počtů stávajících poptávek, příloh a outboxu po zkoušce 0105. Ověří také dostupnost Time Travel. SQL není logován ani nahráván do artefaktů a dočasná kopie se po dokončení odstraní; živou zálohu/obnovu nenahrazovat Git rollbackem. Teprve poté aplikuje 0105, ověří schéma a nasadí kód bez změny bindingů, SEO, Google Access, souhlasů, rozesílek a cronu. Po nasazení dvě skutečné TEST poptávky přes zákaznické formuláře s 10 syntetickými fotkami, pouze do vlastního operátorského mailboxu, bez skutečných zakázek. Ověřit 2 záznamy, 20 příloh a 4 převzetí mailovým poskytovatelem, následně skutečnou schránku; neztotožňovat převzetí poskytovatelem s doručením. Není dovoleno obnovit produkční databázi automaticky, přepsat mezitím příchozí zákaznická data ani opakovat TEST po neurčitém výsledku. AI vypnutá.


### Správa ceníku (připravovaná změna)
Ve chráněné administraci `/staff#pricing` může správce upravovat sazby stěhování a vyklízení včetně obou vozidel, objemu, zaplnění, přístupu a rozpětí. `GET /api/pricing` vrací veřejné sazby a revizi bez osobních údajů, bez cache. Ceny zákaznických kalkulaček, serverové přepočty a výběr rozsahu z fotografií používají stejné sazby. Neukládat osobní údaje nebo interní marže do ceníku. Výchozí revize 0 zachovává stávající ceny; historické poptávky se nepřepočítávají. Uložení je auditované a atomické, zastaralá revize je odmítnuta. Otevřené kalkulačky aktualizují ceník při změně polí, návratu na stránku a nejpozději při dalším 15s intervalu viditelné stránky (pokud spojení funguje). Při nedostupnosti nejde odeslat poptávku s potenciálně starým ceníkem. GitHub Pages zůstává oddělené demo se statickou revizí 0.

Před nasazením výslovně schválit a ověřit aditivní D1 migraci `0106_price_lists.sql` v cílové DB, zálohu/obnovovací bod a aktuální produkční konfiguraci. Nasadit přes přesnou CI ověřenou revizi bez změn ostatních příznaků, domén, cronů, účtů či indexace. Rollback Workeru nemění uložené verze. Neprovádět žádnou testovací změnu živého ceníku; přejímka změn probíhá izolovaně.


## 30. 12. 2026 – GA4 na zákaznickém webu
Jan schválil GA4 pro zvladnem.to a obě kalkulačky. Stream G-17BKD2PP49, jen po nové volbě na jednotlivých hostech. Zachovat oddělení QA (?qa=1), TEST a interních stránek. Bez reklamních funkcí. Ověřit příjem v GA4 po nasazení a opakovat test souhlasů při změně měření.


### 30. 12. 2026 – podrobnější GA4
Jan chce rozšířit analytiku. Rozměry událostí service, source_group, site_language, page_kind, quote_mode. GA4 odděluje google_ads a sklik, TEST přes ga_test=1 má source_group=test a žádnou konverzi. Pro běžné QA dál používat qa=1 bez GA. Neodesílat hodnoty polí, texty chyb, adresy, fotky ani identifikátory. Sleduj calculator_edit_start, estimate_completed, inquiry_start, inquiry_edit_start, submit_attempt a generate_lead. Počítej průchody po relacích a službách. Interní data a GA4 nesčítat.

## 30. 12. 2026 – reklama a provize
Jan schválil tabulku denních nákladů 0109 po privátním exportu a ověřené zkušební obnově. Pouze marker [cost-0109] s kontrolou hlavní větve. Přehled správce /staff#ad-results. Schválený nový souhlas váže kategorii kanálu na poptávku, bez osobních údajů v GA4. Náklady jsou skutečné denní součty v Kč bez DPH za kanál a službu, den podle Prahy. Bez úplných nákladů nezobrazovat návratnost. Nezaměnit kredit, rozpočet, návrh provize a úhradu. Žádné zpětné odhady zdroje.

### Místní kalkulace, zavolání a hodnocení (30. 12. 2026)

- 238 oblastí × dvě služby. Odkazy u modelových cen upravují rozsah a přednost města, včetně českých i anglických kalkulaček. Přípravu zakázek pokrývá 18 průvodců a 6 místních příkladů postupů v češtině. Nové stránky přidávej podle skutečných dotazů, bez plošného kopírování.
- Zpětné zavolání je samostatná poptávka bez zákaznické pošty a marketingu. Argument callback, uložení callback-v1, při TEST nevolat. Standardní příjem i souhlasy zůstávají oddělené. Browser test je součástí tools/photo-browser-test.mjs.
- Veřejné reference patří profilu provozovatele. Počet realizací projektu bere /api/completed-counts pouze z potvrzených prací a nezobrazuje se při nule. Odkaz na hodnocení je dobrovolný po zadání e-mailu. Jen nové přihlášené a potvrzené zakázky, hodinová kontrola. Při odvolání žádosti odstraň u příslušného záznamu volbu review_request před dokončením, při nejasném výsledku zkontroluj review_request_check_required nebo chybějící výsledek u review_request_claimed. Neopakuj odeslání bez ověření.
- Galerie v tools/public-work.mjs čeká na podklady. Až po samostatném svolení k veřejnému použití a ruční kontrole soukromí přidej očištěné soubory assets/work/<id>-before.webp a <id>-after.webp a schválenou položku approvedWork s id, service (moving nebo clearance), cs, en, crew, hours, price a approved=true. Zveřejni jen výsledné schválené exporty a údaje. Souhlas a soukromé originály do veřejného repozitáře nepatří. Další krok je ověřit první skutečný průchod se souhlasem a první schválenou dvojici fotografií.
