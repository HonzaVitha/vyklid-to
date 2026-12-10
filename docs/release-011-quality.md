# Release 0.11 quality gate
- Both service pages: Czech language, unique titles/descriptions, noindex while demo, Open Graph metadata, shared logo, responsive typography. No false business claims.
- Before production: verify exact registered domain and operator; configure per-host HTTPS, canonical URLs, robots, sitemap and factual structured data; do not generate fake local offices or reviews. .to geographic tradeoff remains.
- Replace external image and font dependencies with optimized licensed local assets; measure LCP/INP/CLS on real mobile. Validate accessibility, keyboard focus, contrast and form errors.
- Test deployed version marker, all service switches, floor/lift/carry price changes, quote URL round trip, media selection, inquiry date validation, consent withdrawal. Test frontend/backend parity, persistent lead receipt and duplicate requests. Moving price is not implemented. 
- Keep noindex until working inquiry flow, privacy and verified operator data. Do not spend on ads until real lead receipt and consent-aware conversions verified.
- AI: public factual catalog exists, API source exists but is undeployed; MCP and media analysis planned. No ranking guarantees.
- Deployment verification required: check public HTML version against repository commit; HTTP status, rendered mobile and desktop, console errors. GitHub connector cannot force Pages configuration.
