# Samostatná obsahová poradna
První verze článků pro domácnosti a firmy, české publikum, jižní Čechy a Praha. Doména zatím NENÍ vybrána. Jan 26.12.2026 upřesnil, že chce jinou již vlastněnou doménu než advitha.cz. Nepřesměrovávat domény aktivních projektů a nezřizovat placenou službu bez schválení.

Veřejná poradna otevřeně uvádí společného provozovatele. Nesbírá poptávky ani osobní údaje, nepublikuje fiktivní recenze či pořadí. Poptávkový proces zůstává na existujícím webu. Odkazy na Advitha.cz jsou veřejné; doplnění přímých odkazů na ostrý Vyřešíme.to je podmíněno skutečným funkčním hostname. Předprodukce má noindex a je oddělená od hlavního Workeru, D1 i Resendu.

## Náhled
```sh
node editorial-portal/build.mjs
python3 -m http.server 8080 --directory editorial-portal/dist
```
Předprodukční výstup má noindex na HTML a v _headers, robots zakazuje crawlery, žádná veřejná sitemap.

## Nasazení po schválení
Připojit nový statický projekt Cloudflare Pages na oddělený hostname/dříve vlastněnou doménu. Nepřepisovat stávající DNS záznamy Advithy, domén pro gelato, Palubní počítač ani hlavní projekt. Zkontrolovat DNS/HTTPS, informace o provozovateli a soukromí (včetně skutečného hostingu), redakční kontrolu obsahu, aktuálnost modelů cen, odkazy a přístupnost. Projít celou zákaznickou cestu; ostré Vyřešíme.to připojit teprve po přejímce.

Teprve potom generovat produkční statické soubory pomocí:
```sh
PORADNA_APPROVED=yes PORADNA_ORIGIN="https://schvaleny-vlastni-hostname.example" VYRESIME_LIVE_ORIGIN="https://overeny-ostry-hostname.example" node editorial-portal/build.mjs --publish
```
Proměnnou VYRESIME_LIVE_ORIGIN vynechat, pokud ostrý web není funkční a schválený. Indexovat pouze výsledný ostrý hostname, ověřit robots, X-Robots-Tag, canonical, sitemap a skutečnou indexaci. Sitemap a allow pro OAI-SearchBot nezaručují pozice. Odeslání sitemap není důkaz indexace.
Měření později: přidat měření referral návštěv na cílovém webu pouze v souladu se schválenými souhlasy a po ověření měřicích účtů. Úspěch = skutečná Dorucená poptávka, provedená zakázka a provize, ne počet návštěv. 
## Ověření
```sh
node --test editorial-portal/check.test.mjs
```
Testy se týkají generátoru poradny. Nemění ani nedokládají produkční funkce hlavního webu.
