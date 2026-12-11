# Předprodukce – evidence a provoz

Vlastník realizace: aktuální relace Codex. Zadavatel/provozovatel: Jan Vitha. Cíl: skutečný veřejný příjem nezávazných poptávek, bez rozšíření administrací. Hlavní evidence tohoto převzetí; historické release dokumenty jsou starší podklady.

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

## Návrat a vlastní doména

Před novým vydáním zaznamenat přesné ID aktuální Worker verze. `wrangler rollback <version-id> --config backend/wrangler.jsonc` vrací kód; databázi nevrací a nové poptávky se nesmí ztratit. Při incidentu lze vypnout nové příjmy pomocí `INQUIRIES_ENABLED=false`, zatímco e-mailový cron dál zpracovává už uložené zprávy.

Připojení vlastní domény je další Janem požadovaný krok po přejímce. Ověřit vlastnictví domény, DNS a HTTPS; přidat přesný hostname do Turnstile. Potom nastavit canonical, sitemap a skutečné indexování. Předprodukce má `noindex` na HTML/HTTP a robots zakazující indexaci. Dřívější místní stránky jsou připravené šablony, nikoli ověřené místní provozovny; před indexací vybrat a doplnit užitečný skutečný obsah.

Pro Google Ads/Sklik/Meta se nyní žádné kampaně ani výdaje nezakládají. Budoucí konverze: `estimate_completed`, `inquiry_start`, `generate_lead` (pouze nově trvale uložená poptávka; UUID jako event ID). Bez odesílání kontaktů do analytiky. Skutečná CMP, IDs účtů a ověřená konverzní měření jsou podmínkou spuštění reklam, ne součástí nynější implementace.
