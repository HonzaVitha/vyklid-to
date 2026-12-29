# Předprodukce – evidence a provoz

## Trvalý produktový cíl — 11.12.2026

Zvládnem.to je jedna značka a doména se samostatnými weby: prioritní vyklízení (`vyklizeni.zvladnem.to`) a stěhování (`stehovani.zvladnem.to`), s rozcestníkem na `zvladnem.to`. Další služby se na zákaznickém webu nezobrazují. Poptávky z celé ČR, hlavní zaměření Praha a Jižní Čechy; termín a proveditelnost individuálně. Doména zakoupena 26. 12. 2026. 27. 12. 2026: Cloudflare na novém účtu eviduje obě servisní subdomény jako vlastní domény cílového Workeru. Zóna `zvladnem.to` je stále pending (nameservery). Kořen blokují dva existující parkovací A záznamy; jejich odstranění a připojení kořene vyžaduje potvrzení. Veřejná dostupnost a HTTPS zatím neověřeny. Zobrazované jméno `MAIL_FROM` na cílovém Workeru bylo ověřeno a změněno na Zvládnem.to; ověřená odesílací e-mailová doména zůstává stejná. Příjem, metriky a portály nadále vypnuté; žádné nové TEST poptávky. Historické názvy Workeru, D1, GitHub prostředí a proměnných nepřejmenovávat, protože jsou součástí funkčního nasazení. Podrobný stav zůstává v jediném [živém plánu](https://chatgpt.com/space/page_f75f0de85a6c819181927e8593123f6c). Následující datované pasáže jsou historické doklady; starý název a dřívější cíle v nich neznamenají aktuální doménu.

## Sdílení kalkulace stěhování — 11.12.2026 (předprodukce)

- Nasazeno ve Worker verzi `f79e22fb-d787-443a-8640-20fa3dab4a78`, předchozí nasazení této změny `63bf66c1-9524-42a2-9d78-1eacba9349e4`. Sdílení orientační ceny je dostupné CZ/EN: kopírovací tlačítko a odkaz e-mailu vytvářejí URL se stabilními indexy voleb. Odkaz obnovuje rozsah, vzdálenost, patra, výtahy, přenášení, doplňkové služby a lokalitu a přepočítá odhad. Neobsahuje přesné adresy, kontakty, PSČ, poznámku ani termín. Příjemce může následně sám zvolit pokračování k nezávazné poptávce; potvrzovací formulář se neotevře automaticky.
- Kontroly: `npm test` 21/21 a `npm run check` (build + Wrangler dry-run) prošly. Nasazení nevyžadovalo migraci databáze. HTTP HEAD na CZ/EN stránkách stěhování, `/intake.js` a `/api/health` vrátil 200; stránky zachovávají `X-Robots-Tag: noindex`.
- **Prohlížečová kontrola:** skutečná předprodukční UI ověřena v CZ i EN. Odkaz s volebními indexy obnovil 2+kk, standardní vybavení, Třeboň, 20 km, oba přístupy a zobrazil orientační odhad 3 600–5 200 Kč/CZK. V EN tlačítko ohlásilo „Link copied.“; obsah schránky nebylo možné nezávisle přečíst. Sdílecí URL v kontrolovaném odkazu neobsahovala přesné adresy ani kontakty. Mobilní viewport, obsah schránky a odeslání navazující poptávky v této přejímce ověřeny nebyly. Automatické kontroly zahrnují jazykovou paritu a vyloučení soukromých polí.

Vlastník realizace: aktuální relace Codex. Zadavatel/provozovatel: Jan Vitha. Cíl: skutečný veřejný příjem nezávazných poptávek, bez rozšíření administrací. Hlavní evidence tohoto převzetí; historické release dokumenty jsou starší podklady.

Jan 11.12.2026 změnil hlavní milníky: F1 je celý perfektně připravený a spuštěný web včetně SEO, měření, práva a provozu; F2 reklama a sběr poptávek; následně realizace/ekonomika, administrace/automatizace a další služby. Níže uvedené starší přejímky základů a funkčního příjmu jsou dokončené dílčí výsledky nové F1. Neznamenají, že je celá nová F1 uzavřená. Aktuální přiřazení a stav vede výhradně původní živý projektový plán.

## Ověřeno 10.–11. 12. 2026

- GitHub přístup k `HonzaVitha/vyklid-to`; výchozí commit `0b21b58239687e3f3e8d99ff5e63063ed9d961ce`. Původní pracovní strom byl čistý.
- Cloudflare OAuth funguje; původně Worker ani D1 pro tento projekt neexistovaly. Vytvořen samostatný Worker `vyresime-to-preprod` a databáze stejného názvu v WEUR.
- D1: všech šest migrací prošlo lokálně i na vzdálené nové databázi. Opravena kolize původních dvou tabulek `jobs`; původní tabulky nejsou mazané.
- Resend: přihlášení do Janova existujícího účtu a ověřená odesílací doména `letenky.calverdeneditorial.com`. Zapojen ostrý Turnstile widget s přesným hostname. Jan 11.12.2026 výslovně schválil vytvoření vyhrazeného sending-only klíče. Klíč „Vyřešíme.to – odesílání Worker“ byl vytvořen pro tuto doménu a uložen jako MAIL_API_KEY do Cloudflare Secrets; hodnota nebyla zveřejněna ani uložena do repozitáře. Nepoužitý klíč z prvního pokusu o přenos byl zrušen.
- Čtení cílové schránky přes připojený Gmail účet funguje. Nejde zatím o důkaz doručení nových testů.
- ARES REST potvrdil provozovatele, IČO a sídlo. Jan dodal jméno a IČO v tomto chatu.
- `npm test`: 13 úspěšných testů. Zahrnují skutečný SQLite schema/batch rollback, opakování po ztracené odpovědi, duplicitu z jiné karty, ochranu původu, Turnstile hostname/action, limity, výpadek poskytovatele, dlouhou frontu, nejisté doručení a uzavřené staff API.
- `npm run check`: úspěšný build a Wrangler dry-run. Skutečné prohlížečové testy se evidují níže samostatně.

## Dokončená přejímka – 11.12.2026

- **10/10** poptávek odeslaných skutečnými veřejnými formuláři: 5 stěhování a 5 vyklízení. Žádné přímé API odeslání ani ruční e-mail nenahrazovaly UI.
- **10/10** odpovídajících trvale uložených řádků v D1; žádný testovací duplikát.
- **10/10** úplných operátorských e-mailů fyzicky načtených ve schránce provozovatele; **10/10** poděkování načtených na kontrolovaných testovacích zákaznických aliasech. Všech 20 zpráv je v Doručených. Fronta má 20 potvrzených provider ID, 0 neodeslaných a 0 čekajících na dohledání.
- Každé viditelné UUID z browseru bylo porovnáno s D1 a oběma e-maily. Kontrola zahrnovala adresáta, Reply-To, kontakty, termín, adresy, přístup, zaplněnost, doplňkové požadavky, poznámku, orientační cenu i SPF/DKIM.
- Poslední TEST10 ověřil finální klientské vydání `39199974-36dc-44ad-bda3-aa242f913d88`: skutečný viewport **390 × 844**, scrollWidth390 před i po odeslání, živý Turnstile a jediný klik po automatickém zpřístupnění tlačítka. Bez konzolových chyb aplikačního originu; viewport obnoven.
- Původní GitHub Pages adresa byla po sloučení skutečně ověřena v prohlížeči: úvod i stránka stěhování přesměrují na Worker se zachováním parametrů a sekce. Předvyplnění známé lokality z odkazu (Třeboň) prošlo; neznámý parametr ponechá výchozí volbu.
- `npm run check` prošel i pro finální klientskou verzi. Veřejný intake.js byl zpětně porovnán hashem se zdrojem.

| Test | Služba | Viditelné UUID | D1 | Operátorský e-mail | Poděkování |
|---|---|---|---|---|---|
| TEST 01 | Stěhování | `578f52b2-7dfb-44ed-b102-0734f7037604` | ano | ano | ano |
| TEST 02 | Stěhování | `5f8c8c4f-9829-47c3-9bd9-3e441b6cfd3a` | ano | ano | ano |
| TEST 03 | Stěhování | `998cd4af-eaa6-4896-b595-b17b0e714e34` | ano | ano | ano |
| TEST 04 | Stěhování | `3354a1d3-1a17-4b33-af28-be3b12750226` | ano | ano | ano |
| TEST 05 | Stěhování | `c8b82e7d-d31c-4676-8f34-48c4d8512a99` | ano | ano | ano |
| TEST 06 | Vyklízení | `dfcfd8f2-e41a-4749-a002-988dc57a8c6f` | ano | ano | ano |
| TEST 07 | Vyklízení | `1cf66156-9ff1-4496-9037-2a177b38dc6a` | ano | ano | ano |
| TEST 08 | Vyklízení | `8894e684-4be8-46e9-8da5-5084540fb56f` | ano | ano | ano |
| TEST 09 | Vyklízení | `ada83531-2d4d-4ec1-9815-e34e846e290f` | ano | ano | ano |
| TEST 10 | Vyklízení | `a313bae6-cd10-4ce0-8318-0cda4864d9f0` | ano | ano | ano |

Jde výhradně o fiktivní kontakty TEST01–10 s poznámkou, že zakázka nemá být realizována. Soukromá podrobná evidence mimo repozitář: `outputs/vyresime-acceptance-20261211/browser-results.json`, `d1-evidence.json`, `mail-evidence.json`, `delivery-verification.json` v nadřazeném pracovním prostoru. E-mailová těla, Gmail IDs a zákaznické aliasy nejsou součástí veřejného repozitáře.

### Nález a náprava doručitelnosti

První tři dvojice zpráv dorazily do spamu, přestože SPF i DKIM prošly. Po ověření skutečného odesílatele byly cíleně přesunuty do Doručených. Nebyl vytvořen plošný antispamový filtr ani rozšiřována OAuth oprávnění.

V DNS před úpravou neexistoval DMARC pro odesílací doménu ani její parent. Přidán jediný nový TXT `_dmarc.letenky.calverdeneditorial.com` s obsahem `v=DMARC1; p=none;`; původní SPF/DKIM zůstaly zachované. Nejde o zamítací politiku. Zápis byl zpětně ověřen v Cloudflare a ve veřejném DNS. Gmail už potvrdil i DMARC u operátorských zpráv TEST06 a TEST09; při zkoušce se výsledky mezi jednotlivými doručovacími servery ještě lišily a veřejné resolvery vracely během propagace rozdílné stavy DNS. TEST04–10 byly od začátku v Doručených bez ručního přesouvání. Kombinace opravy DNS a pozitivního zařazení prvních zpráv není důkazem, který z těchto kroků samostatně způsobil změnu; budoucí klasifikaci všech cizích schránek nelze zaručit.

Při přejímce byl doladěn čitelný popis částečného zaplnění v e-mailu a zpřístupnění tlačítka po dokončení Turnstile. Zbylým plánovaným krokem je připojení vlastní domény a následná kontrola indexování a případných reklamních účtů.

## Nasazení

### Opravy po hlášení zákaznického průchodu – 11.12.2026

- Reprodukováno: HTML telefonní pattern prohlížeč ignoroval kvůli neescapovaným závorkám/pomlčce ve Unicode sets režimu. Server krátký telefon odmítal, klient jej nepovažoval za chybný. Sdílená validace nyní kontroluje 9–15 číslic, formát a devět číslic za +420; formulář ukazuje konkrétní chybu.
- Kontrola lokality a PSČ používá stejný číselník na klientu i serveru: veřejný ZIP `zv_cobce_psc` České pošty stažený 11.12.2026. Zdroj i SHA-256 jsou v `postal-codes.js`, reprodukovatelný import v `tools/import-postcodes.py`. Všech 145 nabízených lokalit má kontrolu; Letná, Pankrác, Barrandov a Lužiny se kvůli neadministrativnímu názvu kontrolují pouze proti celé Praze. Nejde o ověření konkrétní ulice ani existence adresy. Pro okolní obce zůstává volba „Jiná obec / zatím nevím“.
- Po změně rozsahu stěhování se již zobrazený odhad přepočítá na události input/change. Neplatné km skryjí starou částku a zablokují odeslání; prázdné km zobrazí odhad bez dopravy.
- Všech 145 místních stránek odvozu míří na výběr druhu věcí (`odvoz.html`) se zachovanou lokalitou. Volba nábytku už neprobíhá bez zákazníka. Zahradní odpad, suť a ostatní samostatný odpad zůstávají výslovně připravované. Na všech 725 místních stránkách sjednoceny staré informace o demu, dostupných/připravovaných službách a přesměrování z GitHub Pages na Worker.
- `npm test`: 16/16, včetně HTML v-pattern, krátkých/chybných telefonů a odmítnutí Praha 1 + 37001 bez zápisu do D1 i e-mailové fronty. `npm run check` prošel. Před nasazením evidována předchozí Worker verze `a120c5e1-59a1-4fc7-ac87-25b5b5708c95`; bez migrace či zásahu do uložených poptávek.
- Nasazeno a ověřeno na Worker verzi `c9c4ac03-59e4-4d6c-bc6b-6905286b3122`. Prohlížeč prokázal: Praha 1 + 37001 nepustí vyklízení ke kontaktu; oprava na 11000 pokračuje. Odeslání s telefonem 123 zůstane na neplatném telefonu. Ve stěhování změna 0→150 km ihned změní 2500–3600 na 6500–9400 Kč; -1 km nahradí částku chybou a vypne odeslání; prázdné km uvedou „bez dopravy“. Nesoulad PSČ zastaví i finální odeslání stěhování. Místní odvoz Třeboň otevře výběr druhu věcí a přenese Třeboň až po výslovném výběru nábytku do kalkulačky.
- Dvě další skutečné UI poptávky: **TEST REG 11** (`c61b0f5e-83b6-4721-a442-43736e73bac9`, odvoz nábytku) a **TEST REG 12** (`b432d199-bdcd-4c24-baa6-5d0574dabe9e`, stěhování). Obě potvrzená UUID načtena z D1; kontakty, lokality, vzdálenost a částky odpovídají formuláři. Čtyři outbox záznamy mají provider ID a sent_at, žádný needs_review. V Gmailu načteny všechny čtyři úplné zprávy (2 operátorské + 2 zákaznické), všechny od začátku v INBOX. SPF/DKIM prošly, DMARC potvrzen u tří zpráv; operátorský REG11 hlavičku DMARC neobsahoval.
- REG12 proběhl ve viewportu 390×844; scrollWidth390 při zobrazení obou chyb i po odeslání, žádné konzolové chyby aplikačního originu. Testovací viewport poté obnoven. Žádné přímé API odeslání ani ruční e-mail nenahradily prohlížeč. Kontrola všech 725 lokálních HTML: 0 neexistujících relativních odkazů, 0 zbylých tvrzení o neodesílajícím demu. Podrobná soukromá evidence je v `outputs/vyresime-acceptance-20261211/regression-*.json` nadřazeného pracovního prostoru.

Soukromá konfigurace `backend/wrangler.jsonc` je v `.gitignore`; přístupy zůstávají v Cloudflare Secrets. Nepoužívat `.dev.vars` pro skutečné zákaznické kontakty ani nezveřejňovat jejich obsah.

```sh
npm ci
npm test
npm run check
npm run build
npx wrangler d1 migrations apply DB --remote --config backend/wrangler.jsonc
npx wrangler deploy --config backend/wrangler.jsonc
```

Konfigurace navazuje na `backend/wrangler.example.jsonc`: `name`, vazba `DB`, pravé D1 ID, `PRIVACY_URL=/privacy.html`, veřejný Turnstile sitekey povolený pro přesný hostname, `MAIL_FROM`, soukromý příjemce `OPERATOR_EMAIL`, `PORTALS_ENABLED=false`. Secret `TURNSTILE_SECRET` a `MAIL_API_KEY` zadávat skrytě nebo přes Cloudflare dashboard. Nevypisovat jejich hodnoty do konzole nebo chatu. `INQUIRIES_ENABLED=true` až po zapojení konfigurace. Health endpoint vrací readiness, veřejný sitekey a verzi privacy, žádné tajné hodnoty ani zákaznické záznamy.

Build kopíruje pouze veřejné HTML, JS, CSS, obrázky, písma a místní vstupní stránky. Admin/partner HTML, SQL, testy a dokumentace zůstávají mimo assets.

## E-mailová fronta a obnova

`notification_outbox.sent_at` znamená přijetí poskytovatelem, nikoli důkaz doručení do schránky. `provider_id` umožňuje dohledání v Resendu. Kompletní lidsky čitelný popis je v operátorském e-mailu a zákazník dostává poděkování se souhrnem; žádná soukromá příloha se nepřenáší.

Existující minutový cron vybírá frontu a opakuje chyby s odstupem 2–60 minut. Počet pokusů ani stáří poptávky nezpůsobí její zahazování. Před odesláním se řádek atomicky zamkne na dvě minuty. Stejná zpráva má stabilní Resend idempotency key.

Nejistý síťový výsledek se opakuje se stejným klíčem nejvýše do 23 hodin od prvního pokusu. Pak se uloží `needs_review=1` a čeká se na skutečnou kontrolu v Resendu. Poskytovatel uchovává idempotency key 24 hodin: https://resend.com/docs/dashboard/emails/idempotency-keys. Záznam není smazaný ani označený za doručený. Neprovádět slepé opakování po uplynutí tohoto okna. Po dohledání existujícího e-mailu zapsat potvrzené provider ID; teprve při doloženém neodeslání uvolnit konkrétní záznam k novému pokusu.

Bezpečná provozní kontrola bez čtení kontaktů:

```sh
npx wrangler d1 execute DB --remote --config backend/wrangler.jsonc --command "SELECT kind,COUNT(*) AS total,SUM(sent_at IS NOT NULL) AS provider_accepted,SUM(sent_at IS NULL) AS pending,SUM(needs_review) AS review_required FROM notification_outbox GROUP BY kind"
```

Poptávky i e-mailová schránka obsahují osobní údaje. Mazání se řeší cíleně podle žádosti a skutečné nutnosti uchování; žádný plošný reset, seed ani odstranění databáze.

## Anglická zákaznická verze — 11.12.2026

Jan doplnil angličtinu do zákaznické části webu zejména pro Prahu (tehdejší F3, nyní součást nové F1). `/en/` obsahuje hlavní stránku s vyklízením, `/en/stehovani.html` stěhování, `/en/odvoz.html` výběr typu odvozu a `/en/privacy.html` informace o soukromí. HTML vzniká z českého zdroje při buildu, oba jazyky používají stejné výpočty a obchodní hodnoty. Přepínač zachovává parametry sdílené kalkulace a sekci, nepřenáší kontakty ani poznámky. Původních 725 lokálních šablon zůstává česky; anglické stránky odkazují na vlastní přehled plánovaných oblastí. Vše nadále noindex.

Anglická preference se ukládá do `scope.language`, bez SQL migrace. Jazyk je vyloučen z otisku pro deduplikaci: stejná zakázka v jiném jazyce se nesmí vytvořit podruhé. První přijetí určuje jazyk zákaznické notifikace. Starší české záznamy zůstávají kompatibilní. Operátor dostává český souhrn s upozorněním na angličtinu, zákazník úplný anglický souhrn. Předměty obou notifikací nyní obsahují číslo poptávky. Privacy verze 2026-12-11 uvádí evidenci jazyka; právní přejímka v nové F1 tím není dokončena.

Před změnou: outbox bez čekajících zpráv, D1 export uložen soukromě mimo repo; známá předchozí Worker verze `f4c6c073-8f7c-427f-b5ca-460a595187ab`. Obnova z exportu v tomto úkolu neprobíhala. Kód a JSON ve scope jsou zpětně kompatibilní, rollback nevyžaduje zásah do databáze.

Skutečná UI přejímka na předprodukci, nikoli přímé API:

| Test | Služba | Číslo v D1 | Výsledek |
|---|---|---|---|
| TEST EN 13 | Vyklízení bytu, Praha 1 | 5615a279-2c5b-4b46-9a0a-8a81787c0d8b | Anglická potvrzovací obrazovka, preference en, 9000–12600 Kč, operátorský i zákaznický e-mail v INBOX |
| TEST EN 14 | Stěhování, Praha 2 | c87f312c-4d06-4d8c-8912-6e1808422001 | Totéž, 6500–9400 Kč, zákaznický souhrn anglicky včetně obou adres, přístupu a doplňkových služeb |

U obou testů přečteny skutečné úplné zprávy v připojeném Gmailu; všechna 4 doručení v INBOX, SPF/DKIM/DMARC pass. D1 potvrzuje oba záznamy a odeslané outbox položky bez needs_review. Použity fiktivní kontakty a testovací aliasy vlastní schránky, žádný skutečný zákazník.

V UI také ověřeno: odmítnutí Praha 1 + PSČ 37001 a telefonu 123 s anglickým vysvětlením; automatický přepočet stěhování 0→150 km z 2500–3600 na 6500–9400 CZK; sdílený odkaz a přepnutí EN→CZ→EN se zachovanou službou, rozsahem a lokalitou. Mobilní viewport 390×844 bez vodorovného přetékání u kontrolovaných stránek a formuláře; jazykový přepínač uvnitř šířky. Bez chyb z aplikačního originu; Turnstile má vlastní interní konzolové zprávy. Není to přejímka Safari/Firefox/Edge ani celého zákaznického webu.

Automatické ověření: 20/20 Node testů, včetně anglických e-mailů ze skutečného SQLite outboxu, shodné deduplikace při změně jazyka, obou adres a doplňkových služeb v anglickém souhrnu a integrity generovaných stránek. `npm run check` prošel. Dvě nová UI odeslání navazují na dřívější desetibodovou a dvě regresní přejímky; nenahrazují je.

Přejímkové odeslání proběhlo na Worker verzi `a97a8537-11e5-4d80-b167-47eb6c879e68`. Následně doplněny anglické názvy skupin lokalit, správná preview Open Graph URL a stabilní přístupný název telefonu/PSČ při chybě; kalkulace, ukládání a e-mailový kód jsou shodné s přejatým odesláním. Finální verze se ověřuje podle skutečného deploy záznamu, health a shody veřejných souborů; původní verze pro rollback je uvedena výše.

Finální Worker verze: `969f78f5-96c5-4f08-b5bc-98fd655c10fd`. Health HTTP 200 s aktivním příjmem a privacy verzí 2026-12-11. Všech 10 kontrolovaných souborů (4 anglické HTML, intake, calculator, i18n, slovník, service-entry a česká privacy) má přesnou SHA-256 shodu s buildem; všechny odpovědi nesou noindex. Na finální verzi v prohlížeči znovu ověřeny přeložené skupiny lokalit, anglická chyba telefonu se stabilním přístupným názvem, přechod odvoz→vyklízení se zachováním angličtiny a Prahy 2, soukromí i návrat na anglický úvod.

## Metodická kontrola základů (původní dílčí přejímka)

Pravidla z dostupných podkladů Vibecoding Akademie I a Basecamp jsou adaptována v kořenovém AGENTS.md a CLAUDE.md. Úplná inventura zdrojů, použití, výjimky a obchodní rozhodnutí patří do [jediného živého plánu](https://chatgpt.com/space/page_f75f0de85a6c819181927e8593123f6c). Nedostupná videa nebyla označena za zhlédnutá. Serverless stack a veřejný repozitář zůstaly zachované.

Bezpečnostní nález F1-DEP-01: `npm audit` původního lockfile hlásil 4 balíčky (3 high, 1 moderate) v řetězci vývojového Wrangleru 4.151.0 → Miniflare → undici/ws. Nejde o zjištění úniku údajů ani důkaz napadnutelnosti nasazeného Workeru. Oprava: konkrétní podporovaná verze Wrangler 4.173.1, ověřená v npm a [oficiálním vydání](https://github.com/cloudflare/workers-sdk/releases/tag/wrangler%404.173.1), Node >=22.19.0. Opakovaný audit po instalaci: 0 nálezů ve všech závažnostech. CI nově kontroluje `npm audit --audit-level=high`; pravidelný provozní audit a monitoring patří do nové F1.

Po opravě prošlo 16/16 testů a `npm run check` včetně veřejného buildu a Worker dry-run. Změna aktualizuje vývojové nástroje a dokumentaci; nemění frontend, databázi, kontakty ani nasazenou Worker verzi. V této kontrole nebylo provedeno nové odesílání zákaznických formulářů, obnova D1 ani zapnutí portálů. Dřívější UI přejímka je popsána výše; automatické prohlížečové testy zatím nejsou součástí CI.

## Návrat a vlastní doména (provozní postup)

Před novým vydáním zaznamenat přesné ID aktuální Worker verze. `wrangler rollback <version-id> --config backend/wrangler.jsonc` vrací kód; databázi nevrací a nové poptávky se nesmí ztratit. Při incidentu lze vypnout nové příjmy pomocí `INQUIRIES_ENABLED=false`, zatímco e-mailový cron dál zpracovává už uložené zprávy.

Připojení vlastní domény je další Janem požadovaný krok po přejímce. Ověřit vlastnictví domény, DNS a HTTPS; přidat přesný hostname do Turnstile. Potom nastavit canonical, sitemap a skutečné indexování. Předprodukce má `noindex` na HTML/HTTP a robots zakazující indexaci. Dřívější místní stránky jsou připravené šablony, nikoli ověřené místní provozovny; před indexací vybrat a doplnit užitečný skutečný obsah.

Pro Google Ads/Sklik/Meta se nyní žádné kampaně ani výdaje nezakládají. Budoucí konverze: `estimate_completed`, `inquiry_start`, `generate_lead` (pouze nově trvale uložená poptávka; UUID jako event ID). Bez odesílání kontaktů do analytiky. Skutečná CMP, IDs účtů a ověřená konverzní měření jsou podmínkou spuštění reklam, ne součástí nynější implementace.

## Oddělené stránky vyklízení a stěhování — 11. 12. 2026

Pracovní větev `codex/f13-calculation-sharing-20261211` sjednocuje vstupní web na vyklízení jako hlavní službu a odděluje kalkulaci i poptávku stěhování na vlastní stránku. Worker obsahuje budoucí mapování kořene `stehovani.vyresime.to` na `/stehovani.html` (EN na `/en/stehovani.html`); hlavní hostname vyklízení použije kořenovou stránku. Předprodukce dál používá adresy `/` a `/stehovani.html`. Vlastní doména a DNS nejsou připojené. Budoucí služby mají stav „připravujeme“; kalkulačka ani formulář vyklízení nepřijímají kombinovanou poptávku na stěhování.

Na vyklízení jsou veřejně uvedeny tři příklady orientačních cen z modelu kalkulačky, bez kontaktu. V obou jazycích je uveden příjem poptávek z celé ČR se zaměřením Praha a Jižní Čechy a individuálním potvrzením realizace/ceny/termínu. Fotografie a video zatím nelze přiložit; stránka říká, jak rozsah zadat textem. V této změně se netestovalo nové odeslání formuláře, aby nevznikly nepotřebné testovací záznamy; existující regrese příjmu a e-mailů zůstaly součástí automatické sady.

Ověření této revize: `npm test` 22/22; `npm run check` úspěšný včetně allowlist buildu a Wrangler dry-run. Po deploy HTTP 200 pro `/`, `/en/`, `/stehovani.html`, `/en/stehovani.html`; všechny odpovědi nesou `X-Robots-Tag: noindex`. `/api/health` hlásí `status: ok`, `inquiries_enabled: true`, verzi soukromí `2026-12-11` a aktivní služby. Prohlížečově ověřena anglická stránka vyklízení: přístupné anglické tlačítko, příklady částek v CZK, lokalita, odstavce o kalkulaci a stav dalších služeb. Předchozí stabilní nasazení před změnou bylo `822f8ef0-ba65-4258-a613-827f7ce322ee`; poslední deploy po této kontrole je uveden v Cloudflare deployment logu (Worker version `5a201888-9c74-4369-9b63-7bba47f474a8`).

Přesné budoucí adresy potvrzené Janem jsou `vyklizeni.vyresime.to` a `stehovani.vyresime.to`, pod vlastněnou hlavní doménou `vyresime.to`. Doménu zatím nekupovat; nákup je placená akce a čeká na výslovné Janovo schválení po dokončení obsahu a technické přípravy. Vstup dodavatelů není podmínkou příjmu poptávek ani spuštění webu; konkrétní realizace se řeší až po poptávkách.

## Stěhování: příklad vozidel a doložené hodnocení — 11.12.2026

Stránka `/stehovani.html` nyní obsahuje vlastní inline SVG ilustraci menší dodávky a nákladního vozu (nejde o převzatou grafiku z inspiračního webu), s přístupným názvem a popisem. Text výslovně říká, že vozidlo a dostupnost se volí/potvrzují podle konkrétní zakázky. Doplněn je příklad orientační ceny podle modelu kalkulačky, zkušenost se stěhováním uváděná od roku 2005 a zvlášť údaj, že podnikání pod IČO 88542190 je evidováno od roku 2012. Veřejný citát „Naprostá spokojenost. Výborná domluva.“ je krátce uveden jako hodnocení profilu Jan Vitha na Firmy.cz (2023), s odkazem na původní profil. Google a Poptávej jsou pouze odkazy na profily; jejich jednotlivá hodnocení jsme v této kontrole neověřovali a žádné další citáty nepřebíráme. Inspirační web je `https://stehuju.cz/`; grafiku jsme nekopírovali.

EN odstavec úvodu byl při prohlížečové kontrole nalezen v češtině, doplněn do `translations.js` a po nasazení znovu ověřen v EN UI. `npm test` prošlo 22/22; `npm run check` prošlo (build a Wrangler dry-run). Předprodukční deploy verze `e32e30ab-ba43-4ff8-a27a-5f5b3ba211cb`; po reloadu `/en/stehovani` je anglický odstavec, příklad ceny, SVG, zkušenosti a připsané hodnocení viditelné. Tato změna neověřovala nové odeslání poptávky. Předprodukce zůstává noindex a vlastní domény nejsou připojené.
## Stěhování: příklady cen a samostatný rozsah — 11.12.2026

Na samostatné stránce stěhování jsou nyní dva výslovně modelové příklady z kalkulačky: byt 1+kk za 3 000–4 300 Kč a byt 3+kk za 3 600–5 200 Kč při uvedených předpokladech (běžné vybavení, 20 km, přízemí, krátké přenášení). Text zdůrazňuje, že nejde o dokončené zakázky ani potvrzené nabídky; cenu, možnost realizace a termín potvrdíme individuálně. Doplněny jsou kroky služby a FAQ v češtině i angličtině. Formulář stěhování již nenabízí vyklízení jako doplňkovou volbu; obě služby zůstávají na oddělených stránkách. Obsah a překlady jsou v `stehovani.html` a `translations.js`.

Přejímka po nasazení: skutečný prohlížeč zobrazil českou i anglickou stránku stěhování včetně cen, postupů a FAQ; ověřeno, že ve stěhovacím formuláři není volba vyklízení. Samostatná stránka vyklízení byla rovněž zkontrolována a nadále uvádí své ceny, postup i připravované služby. `npm test` prošlo 22/22 a `npm run check` prošlo včetně buildu a Wrangler dry-run. Nasazení: `https://vyresime-to-preprod.honzavitha.workers.dev/`, cesty `/stehovani.html`, `/en/stehovani.html`, `/` a `/en/`. Předprodukce zůstává mimo index; tato změna netestovala nové odesílání poptávky. Vlastní domény nebyly zakoupeny ani připojeny.

## Stěhování: odstranění vzdálenosti od vozidla — 11.12.2026

Na žádost zákazníka byly z formuláře stěhování odstraněny volby vzdálenosti od auta při nakládce i vykládce. Patro a výtah zůstávají. Kilometry celé trasy zůstávají samostatným vstupem kalkulačky, protože vstupují do dopravní části odhadu. Stejná změna platí pro nově sdílené kalkulace; starší odkazy s parametry přenášení se dál otevřou a tyto již nepoužívané parametry ignorují. Server nově přijaté požadavky rozsah přenášení neukládá; historické e-mailové souhrny jej mohou zobrazit.

Ověření: `npm test` prošlo 22/22 a `npm run check` úspěšně sestavilo veřejné soubory a provedlo Wrangler dry-run. Po deploy Worker verze `76671267-020b-4a6d-b74d-8830d5a70c48` prohlížeč v mobilním rozměru 390×844 potvrdil chybějící pole v CZ i EN. CZ kalkulačka pro byt 2+kk, přízemí, trasu 20 km zobrazila orientační odhad 3 600–5 200 Kč; poptávka nebyla odeslána. Předprodukce zůstává noindex.

## Stěhování: přehlednější modelové příklady cen — 11.12.2026

Sekci s cenami jsem předělal na tři samostatné karty pro 1+kk, 2+kk a 3+kk. Původní příklad chybně přiřadil cenu 3 600–5 200 Kč k bytu 3+kk; podle stejného modelu kalkulačky patří tato částka k 2+kk. Pro 3+kk nyní kalkulačka i stránka uvádějí 4 900–7 000 Kč. Všechny příklady předpokládají běžné vybavení, přízemí na obou adresách a trasu 20 km. Text výslovně říká, že jde o nezávazné modelové odhady, nikoli dokončené zakázky nebo potvrzené nabídky, a popisuje nezahrnuté doplňkové práce i proměnné skutečné ceny.

Přidán automatický test shody těchto tří částek s kalkulačkou. `npm test`: 22/22; `npm run check`: úspěšný veřejný build a Wrangler dry-run. Předprodukce `https://vyresime-to-preprod.honzavitha.workers.dev/` nasazena Worker verzí `c5dc7127-9420-4f92-aca8-2a3d64d9750e`. V reálném prohlížeči ověřeny CZ a EN stránky stěhování a všechny tři přeložené příklady. Poptávkový formulář nebyl odeslán. Předprodukce zůstává mimo index.

Tento záznam opravuje starší nepřesné pojmenování částek v předchozí evidenci; historický záznam zůstává zachován.

## Stěhování: nová ilustrace vozidel — 11.12.2026

Po připomínce k původním hranatým autům byla inline SVG ilustrace předělána na propracovanější scénu s dodávkou a stěhovacím vozem, proporčnějším čelním sklem, koly, světly, stíny a decentní krajinou v barvách webu. Karta používá na mobilu obrázek přes šířku, bez roztahování vedle textu. Přístupný název a popis obrázku jsou zachované a lokalizované.

Ověření: `npm test` 22/22, `npm run check` build a Wrangler dry-run úspěšné. Nasazeno na předprodukci Worker verzí `e4ed620b-a95e-4254-a760-b34f9ea66570`. Skutečný prohlížeč při šířce 390 px zobrazil novou ilustraci i českou stránku; EN alt popis byl ověřen v DOM. Formulář nebyl odeslán.


## Příprava před nákupem domény — 26.12.2026

Jan upřesnil, že nejprve dokončíme web, až poté řešíme nákup nebo obnovení domény. Připraveny CZ/EN stránka Jak to funguje a kontakt, lokální nastavení soukromí (výchozí zákaz nepovinných kategorií, verze a expirace volby; žádné skutečné analytické ani reklamní integrace), omezení first-party událostí na výslovně povolenou konfiguraci a opravený `agent-info.json` se skutečnou readiness. Dále oprava sdíleného CSS odvozu v EN. Předprodukce zůstává noindex, DOM volby a zákaznické odkazy vyžadují přejímku po nasazení. Žádné migrace, nevratné změny, DNS, platby nebo aktivace měření. Před změnou konfigurace měřicích služeb je nutná nová verze souhlasu, kontrola dodavatelů, dokumentace a skutečná přejímka. Zatím jde o připravenou změnu kódu, ne potvrzené nasazení Workeru.


## Přílohy, adresy a měření — 26.12.2026 (příprava, nikoli nasazení)

- Nová migrace `0099_private_photos_metrics.sql` přidává dva oddělené neveřejné datové objekty. Existující poptávky nemění. Fotografie jsou nepovinné, maximálně dvě JPEG do 210 kB každá, zmenšené v prohlížeči, kontrolované na serveru a zbavené APP/COM metadat; jde o strukturální kontrolu, ne plnohodnotný antivirový sken/dekódování. Ukládají se atomicky s poptávkou, neposkytují se veřejným URL, přikládají se pouze do zprávy provozovateli a mažou se z D1 po 30 dnech od přijetí operátorského e-mailu poskytovatelem. Retenci schránky řeší správce.
- Adresní našeptávání a orientační jízda osobním vozidlem přes Mapy.com jsou volitelné, vyžadují výslovné zapnutí uživatelem, konfiguraci a tajný klíč `MAPY_API_KEY`; ruční zadání zůstává. Viz https://developer.mapy.com/rest-api/ a podmínky poskytovatele. Před aktivací ověřit účet, kvóty, atribuci a ochranu údajů; nezapínat placenou spotřebu bez schválení.
- Vlastní agregované měření bez marketingu a bez návštěvnických ID v souhrnech. Denní počty podle služby: page_view, estimate_complete, inquiry_start, generate_lead. Poslední pouze po novém skutečném přijetí na serveru, bez duplicit opakovaného odeslání; měření jen při výslovné aktuální volbě. Nepoužívá se reklamní pixel. Nová verze soukromí: `2026-12-26-first-party-v1`; starší volba není souhlas s novou funkcí. Počty nejsou unikátní osoby ani kompletní návštěvnost.

### Přejímka a zapnutí

1. Na čerstvém checkoutu aktualizovat závislosti příkazem `npm ci`, spustit `npm test` a `npm run check`. Ověřit důvěryhodnou existující privátní konfiguraci Wrangler, cílový Worker a D1, zálohu a možnost rollbacku; klíče a tokeny nikdy neukládat do repozitáře.
2. Na předprodukci aplikovat novou migraci přes Wrangler s existujícím soukromým konfiguračním souborem, například `npx wrangler d1 migrations apply DB --remote --config backend/wrangler.jsonc` (ověřit skutečný název bindingu a databázi). Nasadit build s novými příznaky false. Zkontrolovat health, noindex, kalkulačku, doručení skutečně označených TEST poptávek, D1, obě e-mailové schránky a případné retry. Zaznamenat verzi Workeru.
3. Po ověření migrace a soukromí lze předprodukčně postupně zapnout `PHOTOS_ENABLED`, `METRICS_ENABLED`, `MAPY_ENABLED` (pouze s odpovídajícím klíčem, ověřenými podmínkami a kvótou bez neodsouhlasených plateb). Otestovat CZ/EN a mobil; odmítnutí/neplatný souhlas a odvolání, přijetí a odstranění obrázku, vadný soubor i opakované odeslání, žádné obrázky v potvrzení zákazníka, funkční ruční trasu bez Mapy, změnu adresy, nákladní omezení, limity, agregaci až po souhlasu a deduplikaci. Při chybě příslušnou funkci vypnout; staré fotografie a souhrny nezveřejňovat.
4. Správce před ostrým provozem potvrdí pravidla retence, příjemce a podmínky poskytovatelů. Ověřit reálný provoz od poptávky až k dodavateli a provizi; připravit kvalitní SEO a skutečnou vlastní doménu až po schválení. Předprodukční noindex zůstává.

Žádné změny v DNS, registraci, placených službách, živé databázi, externím indexování ani zapnutí funkcí touto změnou.

## Originální loga pro obě služby — 26.12.2026

Na přání Jana jsou v hlavičkách hlavních CZ/EN stránek použity původní vektorové soubory `vyklizeni-vyresime-to.svg` a `stehovani-vyresime-to.svg` ze složky Google Disku „Vyřešíme.to – loga“. SVG jsou zkontrolovány jako statické cesty a tvary bez skriptů a externích referencí; proporce, nápisy a barvy jsou zachovány. Obrázky se načítají ze stejného hostingu, mají definované rozměry a přístupné CZ/EN názvy. Stěhování odkazuje logem na vlastní službu; vyklízení je nadále dostupné samostatným odkazem. Anglické stránky zachovávají originální české nápisy značky a mají přeložené alternativní texty. Změna pouze v kódu; předprodukční Worker vyžaduje samostatný deploy a UI přejímku. Doména, DNS, indexace, databáze a placené služby beze změny.


## Zotavení formuláře po chybě Turnstile — 26.12.2026 (příprava, nikoli nasazení)

Při nové prohlížečové kontrole stávající předprodukce vznikla klientská chyba Turnstile 600010 (neúspěšná výzva, nikoli prokázaný nesprávný sitekey). Formulář zůstal neodeslaný. Podle [dokumentace Cloudflare](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/) jde o skupinu 600*: challenge failure. Úprava CZ/EN zobrazuje srozumitelnou chybu, zachová vyplněné údaje bez nového uložení a nabízí ruční opakování ověření; neretryovatelné konfigurační chyby se nesnaží automaticky opakovat. Alternativní odkaz na již publikovaný kontaktní e-mail je výslovně samostatná zpráva, nikoli potvrzená poptávka. Opraven je také souběh otevření kalkulačky a načtení konfigurace/widgetu. Serverové ověření, limity, ukládání a fronta se nemění. Nejde o odstranění příčiny zamítnutí výzvy službou Cloudflare.

Automatický regresní test zkouší deset odlišných označených TEST vstupů (5 stěhování, 5 vyklízení) v izolované SQLite databázi, včetně 20 směrovaných notifikací přes simulovaný poskytovatel e-mailu a ověření, že neplatný či chybějící důkaz nezaloží žádný záznam. Jde o simulaci, ne skutečné prohlížečové odeslání ani potvrzené doručení do Gmailu. Po bezpečném získání přístupu k hostingu: zaznamenat původní Worker verzi, ověřit a aplikovat zbývající kompatibilní migraci dle postupu výše, nasadit se stávajícími tajnými konfiguracemi a příznaky false, zkontrolovat health a noindex. Poté zopakovat 5+5 skutečných TEST poptávek v běžném prohlížeči a zkontrolovat UUID, D1/outbox i obě schránky. Nikoli přes obejití Turnstile nebo přímé API. Pokud výzva stále selže, prověřit její stav v autorizované správě Turnstile a běžném podporovaném prohlížeči. V této chvíli je přihlášení do Cloudflare blokátorem; žádný nový živý TEST nebyl potvrzen.


## Vlastní serverová ochrana příjmu — 26.12.2026 (příprava, nikoli nasazení)

Jan schválil alternativu bez povinného Turnstile. Nový režim `INTAKE_PROTECTION=guard` vyžaduje samostatný nejméně 32znakový tajný klíč `INTAKE_GUARD_SECRET`; žádný fallback na nechráněný příjem. Dosavadní explicitní režim `turnstile` (nebo nezměněné původní nastavení) zůstává pro rollback. Nejde o spolehlivý důkaz lidství: vlastní systém je určen pro pilot s omezeným objemem a vyžaduje dohled. Chrání Origin, validaci, honeypot, časově omezenou jednorázovou serverovou relaci uloženou jen jako HMAC, atomické použití relace, limity podle IP/telefonu/e-mailu a globální limit odeslání, rozpoznání nápadných odkazů/opakování textu, deduplikaci. Příliš rychlé či další podezřelé platné poptávky dostanou `spam_state=review`; žádný outbox, e-mail, konverze ani zakázka dodavateli do ručního schválení. Zákazník dostane pravdivé číslo uložené poptávky s informací o kontrole. Odkaz na e-mail je samostatný kontakt, nikoli náhrada webového testu.

Před nasazením:
1. Bezpečné přihlášení do existujícího Cloudflare; zaznamenat původní Worker verzi a prověřit zálohu D1. Aplikovat pouze dosud neprovedené, kompatibilní migrace (včetně `0099_private_photos_metrics.sql` a nové `0100_intake_guard.sql`) na správnou předprodukční D1. Nedělat reset/seed ani mazání historických poptávek.
2. V soukromé konfiguraci/přes správu vytvořit silný náhodný vlastní `INTAKE_GUARD_SECRET` přímo do Cloudflare Secrets; neukládat hodnotu do git, chatu, veřejných assets ani logů. Nastavit `INTAKE_PROTECTION=guard`, zachovat existující Resend klíč, příjemce a ostatní konfigurace, nové volitelné příznaky false. Starý Turnstile tajný klíč ponechat pro rollback a dřívější volitelné funkce. Nasadit build s noindex. Ověřit `/api/health`: release `preproduction-guard-1`, `intake_protection=guard`, aktivní příjem a `turnstile_site_key=null`; ověřit, že relace nevyžaduje externí výzvu.
3. Provozovatel musí denně kontrolovat karanténu. Jen v autorizované správě D1: dotaz `SELECT id, created_at, service, spam_reasons FROM inquiries WHERE spam_state='review' ORDER BY created_at ASC;` Potřebné osobní údaje posuzovat jen soukromě, nevypisovat je do veřejného logu. Po skutečném ověření konkrétního UUID lze změnit stav `UPDATE inquiries SET spam_state='clear' WHERE id=? AND spam_state='review'` v parametrizovaném/bezpečném interním nástroji; trigger atomicky vytvoří běžné notifikace. Potvrzený spam označit `rejected` bez e-mailů; osobní údaje a fotografie v karanténě zahrnout do kontroly retence. Žádné hromadné automatické schvalování. Portál zůstává vypnutý. Pokud karanténu nelze obsluhovat nebo je spam nad únosnou mezí, vrátit nastavení `turnstile` s původními tajnými konfiguracemi a prověřit stav.
4. Zopakovat 5+5 označených TEST skutečně ve webovém UI s běžnými neprivilegovanými formuláři, odlišnými fiktivními kontakty a pouze schválenou testovací Gmail schránkou/aliasy; porovnat UUID, D1, outbox a skutečné doručení oběma příjemcům. Pokud jde o legitimní zadrženou poptávku, vyhodnotit proč, neobcházet kontrolu. Nikdy nezapočítat mock jako doručený e-mail. Žádní skuteční dodavatelé ani doména/indexace.

Izolované Node/SQLite testy procvičují guard režim bez externí verifikace, 10 různých běžných TEST záznamů, 20 simulovaných notifikací přes mock poskytovatele, chybějící/vypršelou relaci, opakování a souběh, karanténu, ruční schválení, globální limit a rollback při neúspěšné databázové transakci. V této chvíli je Dashboard stále odhlášen a hlásí chybu ověření, skutečné nasazení a Gmail přejímka 0/10 čekají. Přidána verze informací o soukromí 2026-12-26-v2.


## Automatické nasazení předprodukce přes GitHub Actions — 26.12.2026

Jan schválil trvalé nastavení, aby aktualizaci nebylo nutné provádět přes opakované přihlášení do Dashboardu. Workflow Validate customer intake má nadále standardní CI pro push a PR; přidává job `deploy-preproduction` pouze po úspěšném CI, pro přesný `main` repozitáře HonzaVitha/vyklid-to, po explicitním zapnutí. Předprodukční cíl je napevno `vyresime-to-preprod` (Worker i jméno existující D1) na `https://vyresime-to-preprod.honzavitha.workers.dev/`. Žádný nový Worker, databáze, vlastní doména, DNS, ostrá indexace nebo placená změna. Nové zdroje se nevytvářejí. Deploy ověří aktuální main, existující Worker/deployment 100 %, metadata DB a recipient, zachová dosavadní tajné klíče a proměnné s `--keep-vars`, zkontroluje D1 Time Travel a povolí jen výslovně schválené dosud neprovedené aditivní migrace 0099/0100; další migrace musí projít samostatným posouzením před přidáním do allowlistu. Ověření po deploy zkontroluje verzi, guard, readiness a noindex CZ/EN. Automatický rollback/obnova D1 se nikdy nespouští. Skutečná UI přejímka a Gmail zůstávají samostatným krokem.

### Jednorázová autorizace vlastníkem

1. V [Cloudflare Account API Tokens](https://dash.cloudflare.com/?to=/:account/api-tokens) vytvořit vyhrazený token pro nasazování, minimálně Workers Scripts Edit/Write a D1 Edit/Write; omezit na správný konkrétní účet a pokud je dostupné, působnost na konkrétní Worker. Nepřidávat DNS, billing, Global API key ani správu jiných účtů. Rozsah oprávnění D1/Workers může být na úrovni účtu, nikoli výhradně jednoho zdroje; toto je citlivý přístup, který má vlastník schválit a může zrušit. Doporučená doba platnosti (např. 90 dní s průběžnou rotací). Získat ID stejného Cloudflare účtu.
2. V [GitHub Settings → Environments](https://github.com/HonzaVitha/vyklid-to/settings/environments) vytvořit prostředí přesně `vyresime-preproduction`. Omezit nasazené větve na `main`, bez tagů; nevkládat přístupové údaje jako repo-wide secrets. Nastavit ochranu main (review změn workflow a deployment skriptu podle dostupných možností). Pokud bude povolen povinný reviewer, nechat GitHub zadržet každý deployment do jeho souhlasu; automatizace nebude obcházet ochranu.
3. V environment secrets vložit `CLOUDFLARE_API_TOKEN` a `CLOUDFLARE_ACCOUNT_ID`. Hodnoty nikdy neposílat do chatu, gitu ani logů, nepřidávat je do repository variables. Při prvním guard deploy skript jednorázově vytvoří náhodný serverový `INTAKE_GUARD_SECRET` přímo při nahrávání Worker verze; existující secret se zachová. Resend `MAIL_API_KEY` zůstává na Cloudflare, nepřenáší se přes GitHub.
4. Teprve po kontrole prostředí v [Actions Variables](https://github.com/HonzaVitha/vyklid-to/settings/variables/actions) založit repository variable `VYRESIME_PREPROD_DEPLOY` s hodnotou `true`. Bez této výslovné volby se deploy job přeskočí. Pro první běh spustit workflow **Validate customer intake** ručně na main nebo použít další ověřený push. Provozní pauza = nastavit proměnnou `false` a podle potřeby zrušit/revokovat token (rozběhnutý job je třeba zastavit samostatně).
5. V logu ověřit úspěch deploy jobu, identifikátor předchozí a nové verze, D1 Time Travel ověření, skutečné health/noindex. Log nesmí obsahovat hodnoty klíčů, výpis D1 ani soukromé bindingy. Workflow nikdy neposílá skutečné poptávky. Provést 5+5 označených TEST v běžném prohlížeči a zkontrolovat D1, Gmail a ruční obsluhu karantény. Bez úspěšného nasazení nelze tvrdit skutečné doručení.

Podklady k přístupům a parametrům: [Cloudflare GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/), [Wrangler deploy a zachování proměnných/secretů](https://developers.cloudflare.com/workers/wrangler/commands/workers/), [GitHub Environments](https://docs.github.com/en/actions/concepts/workflows-and-actions/deployment-environments). Token se nevytváří samotným workflow, účet musí autorizovat vlastník. Testy skriptu jsou izolované; skutečné Cloudflare API zatím není ověřeno.

## Etapa: chráněná evidence, fotografie a zdrojové měření (26.12.2026)

Předchozí přejímka guard režimu: 10/10 skutečných UI poptávek a 20/20 doručených e-mailů; jeden TEST byl legitimně uvolněn z karantény. Automatický deploy z main prošel ([PR #15](https://github.com/HonzaVitha/vyklid-to/pull/15)). V této etapě se připravuje aktivace soukromých JPEG fotografií a agregovaného first-party měření; nové nastavení souhlasu v2 obsahuje výhradně kategorii zdroje. Nikdy se neposílají URL, identifikátory návštěvníků, kampaně s volným textem či kontakty do analytiky. D1 migrace 0101 je aditivní; nepřepisuje staré poptávky. Retence kopií fotografií v databázi je 30 dní od přijetí, včetně karantény. Verze informací o soukromí v3, marketing vypnutý.

Chráněný `/staff` nabízí skutečné DB záznamy, karanténu s evidencí rozhodnutí, nabídky, přijetí, potvrzení dokončení a evidenci návrhu provize, včetně provozního přehledu. Demo mimo build není skutečný portál. Nezapínat `PORTALS_ENABLED`, dokud není skutečně nakonfigurováno Cloudflare Access, přesné audience a team a soukromě zapsány ověřené identity. V izolovaných testech ověřen podpis RSA, odmítnutí padělku/chybné audience/vyřazeného uživatele a oddělení partnerů. Deset testovacích případů 5+5 prošlo v izolované SQLite až k 10 unikátním návrhům provize, s 20 simulovanými e-maily; nevznikly skutečné faktury, příjmy ani objednávky dodavatelů. Test evidence není skutečný obchod. Souhlas, zdroje, přílohy a ochrana soukromí mají regresní testy. Nové feature flagy v ukázkovém nastavení stále false. Automatický předprodukční deploy povoluje 0101, má nastavit fotografie a měření true, Mapy a portály false, ověřit noindex a anonymní odmítnutí všech soukromých kontrolních URL.

Další kroky po úspěšném CI: reálná mobilní UI přejímka s testovacími obrázky, kontrola doručených příloh a souhrnů v D1, ověření odmítnutí analytiky. Mapy teprve s ověřeným klíčem a bez placené změny; ruční vzdálenost zůstává funkční. Skutečné přihlášení pracovníků a partnerů, test zálohy/obnovy v oddělené DB, upozornění na výpadky, právní kontrola a ostrá doména/indexace zůstávají otevřené. Žádné skutečné předávání zakázek, fakturace ani ostrá indexace bez další přejímky.

### Automatická přejímka a nezávislá kontrola

Po úspěšném CI a ostrém deploy výhradně předprodukce lze jednorázově spustit skutečnou browser přejímku při push na main s explicitním markerem `[live-acceptance-261226]` v commit message. Jen první pokus běhu. Playwright otevírá veřejné UI v mobilní/desktop šířce, CZ/EN, vybírá rozsah, adresu, cenu, souhlas a přílohy; žádný přímý POST místo zákaznického formuláře. Deset testů používá jedinečný marker `TEST REG <run_id> NN` a aliasy výhradně schválené testovací schránky; nepředává žádnou zakázku dodavateli. Následuje oddělená kontrola počtů aktuální sady v D1 přes existující scoped token; bez přístupu k individuálním kontaktům. Přijetí poskytovatelem stále nenahrazuje nezávislou kontrolu doručených zpráv v Gmailu. Nevynucuje se opakování neúspěšných UI odeslání; nejdřív prověřit existující záznamy a karanténu.

Samostatný workflow Preproduction operations monitor každých 6 hodin kontroluje health, noindex a uzavření soukromých endpointů, existující DB binding a počty odložených e-mailů/karantény. Je read-only, používá dosavadní scoped prostředí a při nálezu selže viditelně v Actions. Samostatné skutečné doručení provozního upozornění na e-mail zatím není ověřeno; výsledek workflow je první kontrola, nikoli náhrada alertingu. Ruční opakování monitoru je možné bez deploy nebo nových TEST poptávek.


### Přejímka 26.12.2026 20:06 SEČ

[Run 51994035915](https://github.com/HonzaVitha/vyklid-to/actions/runs/51994035915) úspěšně: 10/10 nových skutečných UI poptávek (5 stěhování + 5 vyklízení, CZ/EN, mobile/desktop), všechny clear, D1 10/10 s privacy v3 a marketing=0, 2/2 fotografie; skutečný Gmail INBOX 20/20, 10 UUID po dvou zprávách, obě přílohy pouze v operátorských zprávách. 5 souhlasů a 5 odmítnutí nepovinného měření, žádné měřicí požadavky u odmítnutí; přijaté fotografie a anonymní souhrnné kategorie ověřeny v UI. Žádné skutečné zakázky nebo provize. Worker b039bed7-9e07-42e8-bc9b-45cc1dea3b36. Noindex a anonymní HTTP 401 chráněných URL zachovány. D1 Time Travel dostupnost ověřena. Portály a Mapy nadále vypnuté.

Přidán samostatný test obnovy syntetické SQLite (integrita, referenční vazby, záznam poptávky, outbox, příloha, zdrojový souhrn, provize). Jednorázový kontrolovaný marker `[restore-check-261226]` po úspěšném CI spouští export přes Wrangler jen z ověřené existující předprodukční D1. SQL se uloží do privátní dočasné složky v autorizovaném runneru, obnoví se jen do lokální paměťové SQLite, ověří se integrita, známá sada 10 TEST záznamů, 2 přílohy, 20 mailových záznamů a agregované konverze. Žádná data se nevypisují, neukládají do artefaktů ani do Git; soubor a konfigurace se odstraní. Export může na krátkou dobu blokovat dotazy; podle dokumentace Cloudflare proto neprovádět neřízeně v ostrém provozu. Ověření exportu neznamená obnovu D1 Time Travel, persistentní off-site zálohu ani automatický restore. Vlastní doména a indexace čekají na schválení.

Zdroj `magazine` rozpoznává rovněž doporučující magazín podle hostname, bez potřeby číst původní URL nebo ukládat osobní údaje. Veřejný magazín se nepřesměrovává na předprodukci.

### Prohlížečová kontrola kvality bez zápisu
Po každém úspěšném předprodukčním deployi přibyla samostatná kontrola Chromium/Firefox/WebKit v šířkách 320 a 1280 px, 8 veřejných CZ/EN stránek. Neobsahuje klíče, blokuje veškeré POST a nekontaktuje dodavatele; neodesílá poptávku ani konverzi. Ověřuje navigaci, nastavení soukromí, základní interakce, obrázky, přetečení, chyby stránky a automatické WCAG nálezy přes axe-core. Orientační laboratorní TTFB/load nejsou Lighthouse ani skutečné Core Web Vitals. Automatizace nepokrývá ruční audit ani reálné mobilní Safari. Opravena viditelná verze informace o soukromí v2 na v3 v CZ/EN, regresní test srovnává serverovou a zobrazovanou verzi. Výsledky doplnit z konkrétního CI běhu; nikoli prohlašovat shodu WCAG bez manuálního auditu.


## 26. 12. 2026 – oddělená kopie na nový účet Cloudflare

Jan schválil převod pouze Vyřešíme.to na nový účet Cloudflare (workers.dev subdoména `vithahonza`). Advitha není součástí tohoto převodu. Původní předprodukční Worker a D1 zůstávají v provozu. Jednorázový workflow `.github/workflows/cloudflare-staged-copy.yml` z přesné hlavní větve ověří oprávnění a prázdný cíl, soukromě exportuje D1 do dočasného runneru, ověří obnovitelnost, importuje do nově vytvořené D1 a ověří shodu schématu, počtů řádků a migrací. Žádné exporty v Gitu, artefaktech ani logu. Cílová kopie má vypnutý příjem, plánované odesílání mailů, analytiku, fotky a portál; noindex. Žádný přenos tajných hodnot ze zdrojového Workeru, ostrá doména ani změna DNS. Zatím jde o snapshot, nikoli přepnutí provozu. Nový odesílací klíč, ověření mailů, případná změna snapshotu od doby exportu a přejímka 5+5 skutečných UI TEST poptávek jsou podmínky dokončení migrace. Při částečném selhání nepřepisovat existující cílové zdroje, nejprve je ověřit. Úlohu lze spustit ručně pouze po zadání `staged-copy-261226` nebo prvním explicitně označeným merge commitem. GitHub environment `vyresime-preproduction` má oddělený cílový secret `CLOUDFLARE_MIGRATION_API_TOKEN`; původní dva secrets zůstávají beze změny. Token má 90denní platnost; po přejímce zúžit jeho scope na skutečně vytvořené zdroje.

## Rozšířené souhrnné měření v3 – 29. 12. 2026

Změna odděluje novou analytiku od historických agregátů v2. Nová volba v3 je nezbytná; pokud není aktivován příznak METRICS_DETAIL_ENABLED, v2 zůstává aktivní dle původní konfigurace. Žádné externí sledování, záznamy obrazovky, přesné adresy, kontakty nebo návštěvnické identifikátory. Zaznamenává se pouze povolená událost, široká služba, zdroj, region služby, šířka obrazovky a LIVE/QA. Report předchozího celého týdne (pondělí až neděle v Praze) se počítá deterministicky a ukládá neveřejně při pondělním plánovaném běhu, pouze pokud existuje funkční D1 migrace a aktivní detailní měření. Administrátor je jediná role s přístupem k souhrnům. Poptávky/zakázky/provize z provozních tabulek jsou oddělené od souhlasem podmíněných událostí; provize je evidovaný podklad, nikoli inkaso.

Přejímka před zapnutím: ověřit správný Worker, aktuální revizi, D1 vazbu, export zálohy neveřejně a kompatibilitu. Aplikovat pouze aditivní 0102_behavior_metrics.sql po ověření; nepřepisovat existující záznamy. Bez migrace nezapínat METRICS_DETAIL_ENABLED. V nové verzi potvrdit /api/health (analytics_enabled true a policy 2026-12-29-first-party-v3), noindex předprodukce, ochranu soukromých endpointů, odmítnutí/starý souhlas a nové povolení, 2+2 izolované UI cesty označené TEST s parametrem qa=1; v testu ověřit rozdíl QA/LIVE, žádnou klientem vytvořenou konverzi, neduplikaci a fungující původní příjem. Zkontrolovat data pouze v autorizované administraci, nikoliv GitHub logu. Nepřidávat nové reklamní integrace ani neaktivovat portály bez ověřeného přihlášení a rolí. Rollback: přepnout detailní příznak na false a vrátit ověřenou verzi Workeru; agregované tabulky ponechat. Nasazení na vlastní doméně nebylo součástí tohoto lokálního ověření. Google Search Console pro zvládnem.to dosud není dostupná v připojeném účtu Supermetrics.


## 29.12.2026 – Google OAuth a diagnostika portálu
Integrace poskytovatele Google prošla skutečným testem a Cloudflare eviduje přihlášení existujícího správce se stejnou interní identitou jako před změnou. Přihlášení je omezeno na existující aplikaci portálu; role v D1 odpovídá. `/staff` přesto vrací 401. Hypotéza: přenos assertion hlavičky; doplněna fallback cesta pro podepsaný `CF_Authorization` cookie jen při absenci hlavičky, bez změny kryptografického ověření i oprávnění. Potlačeny duplicity cookie a při neplatné přítomné hlavičce žádný fallback. Diagnostické logy obsahují pouze obecnou fázi odmítnutí, nikdy token či identitu. Příčina není prokázána a reálná přejímka čeká. Omezený deploy z přesného main po CI, žádné migrace a fingerprint všech stávajících bindingů/flagů, noindex a anonymní soukromé URL odmítnuty. Pokud 401 přetrvá, zkontrolovat jen sanitizovanou fázi odmítnutí pomocí live tailu – neukládat hlavičky nebo citlivé údaje.
