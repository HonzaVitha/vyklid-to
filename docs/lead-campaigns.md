# Kampaně pro zájemce – pilot 1 (27. 12. 2026)

**Stav: připravený obsah a otestovaná izolovaná pravidla, nenasazeno.** Tato větev pouze připravuje F2. Nevytváří databázi, žádné skutečné kontakty, odeslání ani veřejný popup. F1, ostré ceny, DNS, indexace a příjem poptávek zůstávají nedotčeny.

## Dvě samostatné cesty

| | Stěhování | Vyklízení |
|---|---|---|
| Cíl | stehovani.zvladnem.to | vyklizeni.zvladnem.to |
| Popup | Stěhujete se? Ušetřete 10 %. | Potřebujete vyklidit byt nebo dům? Ušetřete 10 %. |
| 0. den | Váš slevový kód na stěhování | Váš slevový kód na vyklízení |
| 2. den | 3 věci, které Vám mohou zlevnit stěhování | Jak získat přesnější cenu vyklízení? |
| 4. den | Jak u nás probíhá stěhování? | Co všechno při vyklízení vyřešíme? |
| 7. den | Už víte, kdy se chcete stěhovat? | Kdy potřebujete prostor vyklidit? |
| 13. den | Váš poukaz na stěhování brzy vyprší | Váš poukaz na vyklízení brzy vyprší |

Plné texty předmětů, preheaderů, odstavců a CTA pro obě služby v CZ/EN jsou v [lead-campaigns.mjs](../backend/lead-campaigns.mjs). E-mail 0. dne doplnit o skutečný serverový kód, datum a čas platnosti v Europe/Prague, platné podmínky, bezpečný odkaz zpět do kalkulace a případný odhad, pouze pokud existuje. E-maily 2/4/7/13 jsou obchodní sdělení a mají obsahovat údaje o odesílateli, odkaz pro okamžité odhlášení a List-Unsubscribe; bez aktuálního potvrzeného souhlasu je neposílat. Poukaz i nezávazná kalkulace jsou dostupné i bez marketingového souhlasu. Poslat samostatné ověření vlastnictví e-mailu a případného souhlasu bez reklamního obsahu. Nevkládat falešné zákaznické reference, dostupnost ani garanci termínu.

## UX a experiment

- Zeleno-krémové barvy a služby s vlastními logy; desktop přístupný dialog s klávesnicí, omezením focusu a Escape, mobilní spodní karta; obrázek jen pokud neovlivní rychlost. Nejprve prototyp na izolovaném Workeru, jasně označit TEST.
- Výchozí zobrazení po 15 sekundách na servisní stránce. Nezobrazovat na rozcestníku, ve formuláři, během výpočtu nebo při otevřených volbách soukromí. Respektovat zavření po 30 dní, pokud lze preferenci uložit v souladu se schválenou politikou; jinak pouze jednou v relaci bez perzistentního sledování. Nepoužívat osobní údaje pro experiment.
- Vyžadovat pouze e-mail; volitelný marketingový checkbox nezaškrtnutý. Jasný odkaz na soukromí a úplné podmínky. Kalkulačka i poptávka fungují bez popupu a bez povinného odběru.
- Po výpočtu nabídnout zaslání kalkulace a poukazu inline, nikoli novým překryvem. Pro rozpracovaný výpočet v první verzi neukládat adresy, poznámku, telefon ani fotografie. Bez souhlasu s analytikou neposílat měřicí události.
- Varianty po úspěšné přejímce: kontrola bez popupu, 15 s, 5 s; exit-intent pouze desktop a oddělené následné testování. Testovat vždy jednu změnu, varianty nepřepínat po návštěvě. Výherce podle realizovaných zakázek a čistého přínosu, nikoli počtu e-mailových adres.
- Experiment cen 10 % vs. pevná částka až po samostatném posouzení reálných běžných cen, podmínek, jednotkových nákladů a provize. Nepoužívat uměle navýšenou referenční cenu ani časovač bez reálného konce.

## Napojení na stávající infrastrukturu – zbývá

1. **Cenová politika:** předem stanovit skutečnou běžnou cenu, podmínky a způsobilost první zakázky; výsledná nabídka se slevou musí být potvrzena realizátorem, bez slibu nepotvrzené dostupnosti. Jednorázový kód platí 14×24 h od vystavení, uplatnění v termínu popsaném v podmínkách, realizace může být později. Nepoužívat automatickou slevu na již zadanou zakázku. Nezvyšovat ceny pouze kvůli přeškrtnutému odhadu.
2. **D1 schéma a bezpečné API:** samostatná tabulka leads (UUID, normalizovaný e-mail, služba, jazyk, zdroj kategorie, záznam souhlasu/odvolání, stav ověření/karantény); voucher (nepředvídatelný kód/hash, vydání, expirace, stav a vazba na zakázku), outbox (unikátní lead/day, stav a idempotentní klíč). Přijmout pouze povolené originy, limity, ochrana guard, stejná pravidla pro TEST i ostré žádosti. Bez e-mailu, dokud není žádost bezpečně přijata a uvolněna z případné karantény. Verifikace e-mailu před vydáním poukazu, kódy nelze skládat a opakovaný požadavek neprodlužuje platnost. Dvojitá potvrzení/odhlášení musí být chráněna, bez úniku kontaktů v URL a logu.
3. **Zpětný odkaz:** na správnou službu a jazyk, s existujícími bezpečnými volebními parametry nebo neprůhledným tokenem, nikoli e-mailovou adresou nebo citlivými údaji v URL. Bez výpočtu jen odkaz na službu. Server počítá cenu i uplatnění slevy. Při řádném odeslání poptávky přenést kód a pozastavit prodejní připomínky; transakční potvrzení zůstává.
4. **Resend:** samostatně ověřit doménového odesílatele info@zvladnem.to a Reply-To; stejné zabezpečení jako stávající Worker, žádné přidávání seznamu zákazníků bez souhlasu. Samostatný vypnutý flag LEAD_CAMPAIGNS_ENABLED, cron teprve po schválení. Před každou expedicí znovu ověřit consent, stav, expiraci, prodlevu, potlačení bounce/spam, odhlášení a deduplikaci. Odesílací doména a přeposílání příchozí pošty jsou rozdílné funkce.
5. **Soukromí:** aktualizovat CZ/EN informace o zpracování, retenční dobu a znění souhlasu; posoudit s právníkem před ostrým použitím, zejména podmínky slevy, dokazování souhlasu, odhlášení a uchování suppression listu. Nízká retence neověřených kontaktů; žádné citlivé údaje ani unikátní kódy v analytice. Provozovatel musí být jasně identifikovaný.
6. **KPI:** anonymní/umožněné souhrny (návštěva, zobrazení popupu, lead přijat, e-mail ověřen, poptávka, potvrzená zakázka, realizace, použitý poukaz, inkasovaná provize). Měření jen po odpovídajícím souhlasu a deduplikace podle serverově přijaté události. Nepoužívat počet otevření e-mailů jako hlavní KPI. Hlavní je čistý výsledek po slevě, dodavateli a nákladech.

## Přejímka před spuštěním

Na izolovaném prostředí s vypnutou živou kampaní a při autorizovaných TEST adresách: 5 stěhování + 5 vyklízení, CZ/EN a desktop/mobil, odmítnutí i udělení souhlasu, zavření a návštěva bez popupu, poškozený/expirující kód, duplikát, zablokovaná rozesílka, odhlášení i potvrzená poptávka zastavující sekvenci. Zkontrolovat D1, outbox a skutečné doručení do vyhrazené schránky, nikoli jen API stav. Ověřit kalkulační regresi, ochranu proti spamu, HTML escapování, DNS a doručitelnost. Až po přejímce a schválení F1/ostré ceny/retence/odesílatele/marketingu zapnout samostatný flag.

Lokální kontrola izolovaných pravidel: `node --test backend/lead-campaigns.test.mjs` (5/5). Žádný nový zákaznický kód se zatím nenasazuje, neprovádí se migrace ani skutečné odeslání.
