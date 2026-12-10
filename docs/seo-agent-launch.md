# Vyřešíme.to — SEO / AI discovery / agent commerce
Datum: 2026-12-10. Stav: návrh pro produkci, současné GitHub Pages demo zůstává noindex.
## Architektura
Jedna značka, sdílený backend a zdroj dat, plánované hosty vyresime.to, vyklizeni.vyresime.to, stehovani.vyresime.to, uklid.vyresime.to, zahrady.vyresime.to, odvoz.vyresime.to. Doména dosud nepotvrzena. .to je ccTLD Tonga; ověřovat geografický dopad, případná česká doména jako alternativa, nikoli duplicitní indexace.
## Launch gate
- Ověřit vlastnictví domény, DNS, HTTPS, provozovatele, kontakty, podmínky, DPH, ochranu soukromí, skutečné pokrytí a funkční příjem poptávky. Bez toho neodstraňovat noindex.
- SSR/statické HTML, unikátní title/H1/description, canonical vlastní indexovatelné URL, 301 pro duplicity, správné HTTP 200/404/410, sdílená navigace mezi službami, sitemap pouze skutečných kanonických URL po hostech, robots.txt po hostech, žádné osobní údaje ve veřejném repozitáři.
- Google Search Console DNS ověření domény + sitemap po hostech, Bing Webmaster, Seznam Webmaster, IndexNow jen pro podporované vyhledávače. Ověřit skutečnou indexaci reprezentativních URL, ne pouze odeslání sitemap.
- Google Business Profile a Firmy.cz pro skutečné způsobilé provozovatele; ne fiktivní lokality. Schema.org Organization, Service, areaServed, BreadcrumbList a LocalBusiness pouze s pravdivými viditelnými údaji. Žádné falešné recenze.
- České HTML lang=cs, CZK, skutečné lokální informace, přístupnost, mobilní formuláře, Core Web Vitals p75 LCP <=2.5s, INP <=200ms, CLS <=0.1. Každá místní stránka musí mít samostatnou užitnou hodnotu; žádné doorway stránky.
- OAI-SearchBot, Claude-SearchBot, Googlebot, Bingbot, SeznamBot přístupné produkčním veřejným stránkám i přes CDN/WAF; rozhodnutí o trénovacích robotech GPTBot/ClaudeBot samostatně. Soukromá data chránit autorizací, nikoli robots.txt.
## Agent discovery
Public HTML /pro-agenty a odkazovaný agent-info.json generovaný ze společného katalogu. Volitelný llms.txt není ranking signál ani záruka discovery. Katalog uvádí stav služby, oblast, cenové podmínky, datum aktualizace, měnu, odkaz na kalkulaci, dostupné akce; žádná smyšlená dostupnost.
## API/MCP — plán, nikoli live
OpenAPI 3.1 pro REST a vzdálený MCP adaptér nad stejným backendem. find_services (lokalita, služba), estimate_price (dispozice/rozsah, patro, výtah, vzdálenost, PSČ; vrací rozpětí, měnu, DPH status, předpoklady, verzi a platnost), check_availability (časové okno, region; pouze skutečné kapacity), combine_services, analyze_photos (soukromý upload s informovaným souhlasem), create_inquiry (výslovné potvrzení uživatele, kontaktní údaje v nezbytném rozsahu, idempotency key), get_quote_status (autorizace vlastníka).
Čtení a kalkulace bez povinného účtu, limity proti zneužití, write akce autorizované nebo ověřený kontakt + anti-abuse, žádné závazné rezervace bez potvrzení. Validace vstupů, dokumentace chyb, expirace odhadu, log bez PII, žádná veřejná interní marže. Publikace integrace do kompatibilních klientů podle jejich pravidel; automatická distribuce není zaručena.
## Evidence a KPI
Kalkulace, zahájení poptávky, serverem přijaté poptávky, potvrzené zakázky, tržby, marže, zdroj návštěvy (pokud dostupný), AI referral, API success/latency a chybovost. Testy fixního souboru českých lokálních dotazů v Google/Seznam/ChatGPT/Claude/Gemini/Bing; zaznamenat datum, lokalitu, citace, přítomnost značky a omezení personalizace. Nepovažovat bot crawl za návštěvu ani klientský klik za přijatou poptávku. Nepublikovat statistiky bez počtu vzorků, období a metodiky. Denní kontrola dostupnosti, robots, canonical a sitemap po spuštění; týdenní funnel a indexace.
## Zdroje
https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites
https://developers.google.com/search/docs/essentials/spam-policies
https://developers.openai.com/api/docs/bots
https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
https://o-seznam.cz/napoveda/vyhledavani/seznam-webmaster/
https://modelcontextprotocol.io/
