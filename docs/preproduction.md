# Předprodukce – evidence a provoz

Vlastník realizace: aktuální relace Codex. Zadavatel/provozovatel: Jan Vitha. Cíl: skutečný veřejný příjem nezávazných poptávek, bez rozšíření administrací. Hlavní evidence tohoto převzetí; historické release dokumenty jsou starší podklady.

## Ověřeno 10.–11. 12. 2026

- GitHub přístup k `HonzaVitha/vyklid-to`; výchozí commit `0b21b58239687e3f3e8d99ff5e63063ed9d961ce`. Původní pracovní strom byl čistý.
- Cloudflare OAuth funguje; původně Worker ani D1 pro tento projekt neexistovaly. Vytvořen samostatný Worker `vyresime-to-preprod` a databáze stejného názvu v WEUR.
- D1: všech šest migrací prošlo lokálně i na vzdálené nové databázi. Opravena kolize původních dvou tabulek `jobs`; původní tabulky nejsou mazané.
- Resend: přihlášení do Janova existujícího účtu a ověřená odesílací doména `letenky.calverdeneditorial.com`. Zapojen ostrý Turnstile widget s přesným hostname. Vyhrazený sending-only klíč je připraven k potvrzení; zatím není vytvořený.
- Čtení cílové schránky přes připojený Gmail účet funguje. Nejde zatím o důkaz doručení nových testů.
- ARES REST potvrdil provozovatele, IČO a sídlo. Jan dodal jméno a IČO v tomto chatu.
- `npm test`: 12 úspěšných testů. Zahrnují skutečný SQLite schema/batch rollback, opakování po ztracené odpovědi, duplicitu z jiné karty, ochranu původu, Turnstile hostname/action, limity, výpadek poskytovatele, dlouhou frontu, nejisté doručení a uzavřené staff API.
- `npm run check`: úspěšný build a Wrangler dry-run. Skutečné prohlížečové testy se evidují níže samostatně.

## Aktuální přejímka

- Veřejná adresa existuje. Příjem je zatím vypnutý do bezpečného zapojení klíče a reálné přejímky.
- Mobilní prohlížeč: skutečný viewport 390 × 844, bez vodorovného přetékání na obou stránkách; navigace ze společné úvodní stránky na stěhování prošla. Odhad bez vzdálenosti ukázal cenu s upozorněním na nezahrnutou dopravu.
- Veřejná D1 čtecí kontrola: 0 poptávek před zahájením přejímky. Neproběhlo žádné nahrazení UI testů API voláním.
- TEST 01–05 stěhování: NEPROVEDENO.
- TEST 06–10 vyklízení: NEPROVEDENO.
- Uložení 10/10 a doručení 10/10: NEOVĚŘENO, zatím netvrdit hotovo.
- Nejbližší krok: dokončit schválené odesílání, zapnout příjem, odeslat deset fiktivních poptávek přes UI a porovnat jejich UUID s D1 a skutečnými e-maily.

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
