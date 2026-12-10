# E-mailové notifikace

Aktuální ověřený stav a provozní postup jsou v [preproduction.md](preproduction.md). Tento dokument nahrazuje původní poznámku o desetipokusové frontě.

Přijatá poptávka a operátorská i případná zákaznická notifikace se zapisují společně v atomické D1 transakci. E-mail obsahuje úplný lidsky čitelný souhrn, termín, místo, přístup, kontakty, doplňkové požadavky a číslo poptávky. Odesílatelem je značka Vyřešíme.to; Reply-To směřuje na schránku provozovatele nebo na zákazníka podle druhu zprávy.

Secret MAIL_API_KEY patří pouze do Worker Secrets. OPERATOR_EMAIL a ověřené MAIL_FROM jsou v soukromé konfiguraci. Příjem se nezapíná bez skutečného zapojení. Výpadek poskytovatele nezahazuje poptávky ani e-mailovou frontu. Opakování používá idempotency key; nejistý výsledek starší než bezpečné 23hodinové okno se uchovává k dohledání v Resendu.

Stav sent_at znamená přijetí API poskytovatele, nikoli potvrzení skutečného doručení. Přejímka vyžaduje čtení cílové schránky a porovnání s D1. Příjem přímých zákaznických e-mailů automatickým agentem není součástí tohoto vydání.
