/* Responsive presentation only. The protected HTML and API retain existing role checks. */
export const STAFF_LAYOUT_CSS=String.raw`
:root{color:#000000;background:#ffffff;font:15px/1.45 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
body{min-width:0}
[hidden]{display:none!important}
header{background:#08744b;padding:1rem max(1rem,calc((100vw - 1180px)/2));font-size:clamp(1rem,3vw,1.25rem);line-height:1.35;letter-spacing:-.02em}
main{width:100%;max-width:1180px;padding:1.25rem 1rem 2rem;min-width:0}
h1{font-size:clamp(1.4rem,4vw,2rem);line-height:1.2;margin:0 0 .35rem;letter-spacing:-.035em}
h2{font-size:1.15rem;line-height:1.35;margin:.1rem 0 .75rem;letter-spacing:-.015em}
h3{font-size:1rem}
p{margin:.5rem 0}
#status{font-size:.875rem;min-height:1.35rem;margin:0 0 .8rem;color:#526a5f}
#nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(126px,1fr));gap:.45rem;padding:.5rem;background:#e7ebe3;border:1px solid #d5ddd1;border-radius:13px;margin:0 0 1.15rem}
#nav button{background:#fff;color:#000000;border:1px solid transparent;min-height:46px;padding:.7rem .45rem;border-radius:8px;font-size:.88rem;line-height:1.2;font-weight:650}
#nav button[aria-current="page"]{background:#08744b;color:#fff;border-color:#08744b}
#section-picker{display:none}
#content{overflow:visible;min-width:0}
#content>section{min-width:0}
article{min-width:0;margin:.65rem 0;background:#fff;border-color:#dbe1d8;border-radius:13px;padding:1rem;box-shadow:0 1px 2px #00000009;overflow-wrap:anywhere}
button,input,select,textarea{min-width:0;min-height:44px;font-size:1rem}
button{font-weight:650;line-height:1.2}
button.secondary{border-color:#b9c9bf}
input,select,textarea{background:#fff;border-color:#9cafa3;color:#000000}
input:focus,select:focus,textarea:focus,summary:focus-visible,button:focus-visible{outline:3px solid #bb8b21;outline-offset:2px}
label{font-weight:600;font-size:.88rem;line-height:1.35}
label input,label select,label textarea{font-weight:400;font-size:1rem}
small{font-size:.83rem;color:#526a5f}
aside{border:1px solid #eddcb3;line-height:1.45}
.record-toolbar{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);align-items:end;gap:.65rem;margin:0 0 .85rem;padding:.85rem 1rem;background:#fff;border:1px solid #dbe1d8;border-radius:12px}
.record-toolbar label{margin:0}
.record-count{grid-column:1/-1;color:#526a5f;font-size:.85rem;margin:0}
.records-list{display:grid;gap:.7rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));align-items:start}
.record-card{margin:0;display:grid;gap:.6rem;min-width:0;padding:1rem}
.record-card h2{margin:0;font-size:1.08rem;flex:1}
.record-top{display:flex;align-items:flex-start;justify-content:space-between;gap:.5rem;flex-wrap:wrap}
.record-badges{display:flex;flex-wrap:wrap;gap:.35rem}
.record-badge{background:#e5eee7;color:#08744b;padding:.23rem .5rem;font-size:.74rem;border-radius:20px;font-weight:700;white-space:normal}
.record-badge.test{background:#fff0d3;color:#80530a}
.record-estimate{border-radius:8px;background:#f6f6f6;padding:.65rem .75rem;margin:0;font-size:.9rem;color:#3b5f50}
.record-estimate strong{display:block;font-size:1.15rem;color:#000000;line-height:1.35;font-variant-numeric:tabular-nums}
.record-name{font-weight:650;margin:0!important}
.record-route{font-size:.9rem;color:#456355;margin:0!important;overflow-wrap:anywhere}
.record-card details{border-top:1px solid #e1e6df;min-width:0;padding-top:.45rem}
.record-card summary{min-height:44px;display:list-item;padding:.65rem .15rem;cursor:pointer;font-weight:650;color:#08744b;line-height:1.35}
.record-card details[open]>summary{margin-bottom:.2rem}
.record-card .technical-details{margin:.45rem 0 0;border-top:0;padding-top:0}
.record-card .technical-details summary{font-size:.85rem;color:#526a5f}
.record-card pre{padding:.65rem;background:#f5f6f2;border:1px solid #e0e5df;border-radius:7px;line-height:1.35;font: .78rem/1.5 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%}
.record-card .quote-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr));gap:.65rem;align-items:end}
.record-card .quote-fields label{margin:.25rem 0}
.record-card button{margin:.4rem 0 0;max-width:100%}
.record-action button{width:100%}
.record-card .record-action aside{font-size:.88rem;margin:.5rem 0}
.record-card .record-action summary{list-style-position:inside;background:#e9f1ea;border-radius:8px;padding:.65rem .75rem}
.responsive-table{width:100%;border-collapse:collapse;table-layout:auto;background:#fff;border:1px solid #dbe1d8;border-radius:10px;overflow-wrap:anywhere}
.responsive-table th{color:#3c5a4d;background:#e7ebe3;font-size:.82rem;line-height:1.35}
.responsive-table td{vertical-align:top}
.responsive-table th,.responsive-table td{padding:.65rem}
.responsive-table button{max-width:100%;white-space:normal}
@media(max-width:700px){
 header{padding:.75rem 1rem}
 main{padding:.85rem .75rem 2rem}
 h1{font-size:1.5rem}
 #nav{display:none}
 #section-picker{position:sticky;inset-block-start:0;z-index:5;display:block;margin:0 -.75rem .8rem;padding:.65rem .75rem;background:#ffffff;border-bottom:1px solid #dbe1d8;box-shadow:0 3px 5px #00000008}
 #section-picker select{min-height:46px;font-weight:700;color:#08744b}
 .records-list{grid-template-columns:minmax(0,1fr);gap:.65rem}
 .record-toolbar{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);padding:.75rem;gap:.5rem}
 .record-count{grid-column:1/-1}
 article,.record-card{padding:.85rem}
 .record-card button,#content>button,article>button{width:100%;margin:.35rem 0 0}
 .record-card h2{font-size:1.05rem}
 .record-top{gap:.4rem}
 .record-estimate strong{font-size:1.12rem}
 .responsive-table{display:block;width:100%;min-width:0!important;border:0;background:transparent}
 .responsive-table thead{position:absolute!important;width:1px;height:1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
 .responsive-table tbody{display:grid;gap:.6rem;width:100%}
 .responsive-table tr{display:block;min-width:0;border:1px solid #dbe1d8;border-radius:10px;padding:.3rem .65rem;background:#fff}
 .responsive-table thead tr{padding:0;border:0}
 .responsive-table td{display:grid;grid-template-columns:minmax(6.5rem,40%) minmax(0,1fr);gap:.5rem;align-items:start;padding:.55rem 0;border-bottom:1px solid #e6e9e3;overflow-wrap:anywhere;min-width:0;font-size:.9rem}
 .responsive-table td:last-child{border-bottom:0}
 .responsive-table td::before{content:attr(data-label);font-weight:650;font-size:.78rem;color:#526a5f}
 .responsive-table td> *{grid-column:2;min-width:0}
 .responsive-table td p,.responsive-table td small{margin:0}
 .responsive-table td button{width:100%;margin:0}
 .responsive-table td[data-label="Akce"]{grid-template-columns:minmax(0,1fr)}
 .responsive-table td[data-label="Akce"]>*{grid-column:1}
 .responsive-table td[data-label="Akce"]::before{display:none}
 .lead-table{min-width:0;overflow:visible}
}
@media(max-width:350px){
 main{padding-inline:.6rem}
 .record-toolbar{grid-template-columns:minmax(0,1fr)}
 #section-picker{margin-inline:-.6rem;padding-inline:.6rem}
 .record-card .quote-fields{grid-template-columns:minmax(0,1fr)}
 .responsive-table td{grid-template-columns:minmax(0,1fr);gap:.2rem}
 .responsive-table td>*{grid-column:1}
}
/* Compact work queue: keep all private detail and operations behind a single disclosure. */
.compact-records,.records-list{gap:.42rem}
.compact-record{padding:.62rem .75rem;gap:.22rem;border-radius:9px;box-shadow:none}
.compact-record .record-top{flex-wrap:nowrap;align-items:flex-start;gap:.5rem}
.record-identity{flex:1;min-width:0}
.compact-record h2{font-size:.98rem;line-height:1.28;margin:0;overflow-wrap:anywhere}
.compact-record .record-badges{flex:0 1 auto;max-width:48%;justify-content:flex-end;gap:.2rem}
.compact-record .record-badge{font-size:.7rem;line-height:1.25;padding:.22rem .42rem}
.record-badge[data-state="new"]{background:#eef7f3;color:#08744b}
.record-badge[data-state="contacted"],.record-badge[data-state="quoted"],.record-badge[data-state="offered"],.record-badge[data-state="awaiting"],.record-badge[data-state="confirm"]{background:#fff0d3;color:#80530a}
.record-badge[data-state="assigned"],.record-badge[data-state="done"]{background:#deefe0;color:#08744b}
.record-badge[data-state="lost"],.record-badge[data-state="cancelled"],.record-badge[data-state="archive"],.record-badge[data-state="no_response"]{background:#e6e8e5;color:#46524b}
.record-badge[data-state="review"]{background:#f9e3df;color:#8f3425}
.record-subtitle,.record-price,.record-supplier{margin:0!important;font-size:.81rem;line-height:1.35;color:#465f53;overflow-wrap:anywhere}
.record-price{font-weight:650;color:#08744b;font-variant-numeric:tabular-nums}
.record-supplier{font-weight:650}
.compact-record .record-controls{padding:0;margin-top:.18rem}
.compact-record .record-controls>summary{min-height:44px;padding:.65rem .15rem;line-height:1.2;font-size:.86rem}
.compact-record .record-controls[open]>summary{margin-bottom:.2rem}
.compact-record .record-controls .record-details{margin-top:.65rem}
.compact-record .record-controls .record-action{margin-top:.65rem}
.record-toolbar{gap:.4rem;padding:.55rem .7rem;margin-bottom:.5rem;grid-template-columns:repeat(3,minmax(0,1fr))}
.record-toolbar label{font-size:.78rem}
.record-toolbar input,.record-toolbar select{padding:.4rem;font-size:.9rem;min-height:44px}
.record-toolbar .record-count{font-size:.75rem}
@media(max-width:700px){
 header{padding:.48rem .7rem;font-size:1rem}
 main{padding:.6rem .55rem 1.5rem}
 h1{font-size:1.28rem;margin-bottom:.1rem}
 #status{font-size:.76rem;min-height:1.1rem;margin-bottom:.3rem}
 #section-picker{margin:0 -.55rem .45rem;padding:.4rem .55rem;font-size:.76rem}
 #section-picker select{margin-top:.15rem;min-height:44px;padding:.4rem .55rem}
 .record-toolbar{grid-template-columns:minmax(0,1fr) minmax(0,1fr);padding:.45rem;gap:.35rem}
 .record-toolbar label:first-child{grid-column:1/-1}
 .record-toolbar label input,.record-toolbar label select{margin-top:.12rem}
 .records-list{gap:.38rem}
 .compact-record{padding:.55rem .65rem;gap:.16rem}
 .compact-record h2{font-size:.94rem}
 .compact-record .record-controls>summary{padding:.64rem .12rem}
}

/* Compact management summary and expandable diagnostic panels. */
.summary-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:.5rem;margin:.5rem 0 1rem}
.summary-tile{background:white;border:1px solid #dbe1d8;border-radius:10px;padding:.65rem;min-width:0}
.summary-tile strong{display:block;color:#000000;font-size:1.55rem;font-variant-numeric:tabular-nums}
.admin-fold{margin:.65rem 0;padding:.6rem .8rem;background:white;border:1px solid #dbe1d8;border-radius:10px}
.admin-fold summary{cursor:pointer;min-height:44px;padding:.6rem 0;font-weight:650;color:#08744b}
.record-card{gap:.35rem;padding:.75rem}
.record-card .record-estimate{padding:.35rem .55rem;font-size:.8rem}
.record-estimate strong{display:inline;margin-left:.4rem;font-size:1rem}
.record-card .record-details{padding-top:.15rem}
.record-card summary{min-height:44px;padding:.5rem .15rem}
@media(max-width:700px){.summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* True tabular work queue: aligned columns, compact touchable rows and horizontal scrolling on phones. */
.record-table-scroll{overflow-x:auto;max-width:100%;border:1px solid #d5ddd1;border-radius:6px;background:white;overscroll-behavior-x:contain}
.record-table-scroll:focus-visible{outline:2px solid #bb8b21;outline-offset:2px}
.record-table{width:100%;min-width:990px;table-layout:fixed;border-collapse:collapse;font-size:.81rem}
.record-table.job-table{min-width:1110px}
.record-table th,.record-table .record-row td{padding:.35rem .45rem;border-bottom:1px solid #e1e6df;border-right:1px solid #e8ebe6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
.record-table th:last-child,.record-table .record-row td:last-child{border-right:0}
.record-table th{height:34px;background:#e7ebe3;color:#456355;font-size:.75rem;font-weight:650}
.record-table .record-card.compact-record{display:table-row-group;padding:0;margin:0;box-shadow:none;border:0}
.record-table .record-row{height:44px;cursor:pointer;background:white}
.record-table .record-row:hover,.record-table .record-row:focus-within{background:#f6f6f6}
.record-table .record-row-name{font-weight:700}
.record-table .record-row-price{font-weight:650;font-variant-numeric:tabular-nums}
.record-table .record-row-address,.record-table .record-row-supplier{color:#456355}
.record-table th:nth-child(1){width:14%}.record-table th:nth-child(2){width:12%}.record-table th:nth-child(3){width:13%}.record-table th:nth-child(4),.record-table th:nth-child(5){width:17%}
.record-table th:nth-last-child(3){width:11%}.record-table th:nth-last-child(2){width:12%}.record-table th:last-child{width:6%}
.record-table.job-table th:nth-child(1){width:12%}.record-table.job-table th:nth-child(2){width:10%}.record-table.job-table th:nth-child(3){width:11%}.record-table.job-table th:nth-child(4),.record-table.job-table th:nth-child(5){width:14%}.record-table.job-table th:nth-child(6){width:12%}.record-table.job-table th:nth-last-child(3){width:10%}.record-table.job-table th:nth-last-child(2){width:12%}.record-table.job-table th:last-child{width:5%}
.record-table .record-row-toggle{min-height:32px;padding:.25rem .4rem;width:100%;margin:0!important;background:#e9f1ea;color:#08744b;border:1px solid #bdd0c0;border-radius:5px;font-size:.76rem;white-space:nowrap}
.record-table .record-row .record-badge{display:inline-block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle;padding:.2rem .4rem;font-size:.73rem}
.record-table .record-badge[data-state="new"]{background:#fce2e1;color:#a21c24}
.record-table .record-detail-row>td{padding:0;text-align:left;background:#f8faf7;border-bottom:1px solid #d5ddd1}
.record-table .record-controls{position:sticky;left:0;width:min(100%,calc(100vw - 1.4rem),690px);box-sizing:border-box;padding:.65rem .75rem;margin:0;overflow-wrap:anywhere;white-space:normal}
.record-table .record-controls h2{margin-bottom:.22rem}
.record-table .record-controls p{margin:.25rem 0}
.record-table .record-overview{padding-bottom:.35rem;border-bottom:1px solid #d5ddd1;margin-bottom:.5rem}
.record-table .record-controls .record-details{margin-top:.6rem}
@media(min-width:1200px){.record-table .record-controls{width:min(100%,690px)}}


.lead-filters{display:flex;flex-wrap:wrap;gap:.8rem;align-items:end}.lead-filters label{min-width:145px;margin:0}.lead-filters button{margin:0}.lead-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:.75rem;margin:.75rem 0}.lead-card{background:white;border:1px solid #d5ddd1;border-radius:12px;padding:1rem;min-width:0}.lead-card strong{display:block;font-size:1.75rem;color:#08744b;font-variant-numeric:tabular-nums;margin:.3rem 0}.lead-card small{display:block}.lead-graph{display:flex;align-items:flex-end;gap:1px;height:110px;border-bottom:1px solid #d5ddd1;padding-top:5px}.lead-graph-day{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;height:100%}.lead-graph-day .moving{background:#08744b}.lead-graph-day .clearance{background:#000000}.lead-graph-labels{display:flex;justify-content:space-between;font-size:.8rem;color:#526a5f;margin:.4rem 0}.lead-legend{display:flex;gap:1rem;flex-wrap:wrap;font-size:.88rem}.lead-dot{display:inline-block;width:.8rem;height:.8rem;border-radius:2px;margin-right:.25rem}.lead-dot.moving{background:#08744b}.lead-dot.clearance{background:#000000}.lead-table{overflow:auto;max-width:100%}.lead-table table{min-width:560px}.lead-detail{display:flex;gap:.75rem;flex-wrap:wrap}.lead-detail>div{flex:1;min-width:140px}.lead-good{color:#08744b;font-weight:600}.lead-muted{color:#526a5f}.lead-warning{color:#925410;font-weight:600}@media(max-width:520px){.lead-card strong{font-size:1.5rem}.lead-filters label{flex:1;min-width:120px}.lead-cards{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-card{padding:.75rem}}
`;


export const PRICING_LAYOUT_CSS = '.pricing-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:.5rem 1rem}.pricing-grid label{margin:0}.pricing-actions{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center}.pricing-actions button{margin:0}';

