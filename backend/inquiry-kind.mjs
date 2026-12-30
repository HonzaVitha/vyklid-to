// Treat historical free text conservatively. Only intake can mark ordinary
// prose on a NEW normalized record, after fingerprinting. Never decide fees here.
// SQLite lower() is ASCII-only. Czech letters must remain inside a word
// (regál, regálu, regály) in both the Worker and D1.
const letters='a-zÀ-ÖØ-öø-ž';
export const testLabel=new RegExp('(?:^|[^'+letters+'0-9])(?:retest|test|reg)(?:$|[^'+letters+'])','i');
const marked=value=>testLabel.test(value||'');
const identity=data=>marked(data.name)||marked((data.email||'').split('@')[0]);
export function classifyInquiry(data,mode){
 const note=data.note||'';
 if(mode==='qa'){
  if(!identity(data)&&!marked(note))data.scope.test_context='qa-v1';
  return;
 }
 if(identity(data)||!marked(note))return;
 // Only a lowercase word or sentence-initial Test followed by prose.
 // Preserve tags, numbers, TEST in capitals, REG/RETEST, and control instructions.
 const rest=note.replace(/(^|\s)[Tt]est (?=\p{L})/gu,'$1');
 const simulation=/(?:^|\s)test\s+(?:popt[aá]v|objedn[aá]vk|zak[aá]z|odes[lí]|formul[aá]|kalkula|syst[eé]m|webu|e-?mail|simulac|zkou[sš]|lead|submission|request|enquir|inquir|order|form|booking|message)/iu;
 if(!marked(rest)&&!simulation.test(note)&&!/(?:^|\s)(?:qa|nevolat|neprovádět|nepředávat|neposílat|only|do not|ignore|dummy|photo|callback)(?:$|[^a-z])/i.test(note))
  data.scope.test_context='prose-v1';
}
export const testInquiry=data=>data.scope?.test_context==='qa-v1'||identity(data)||
 marked(data.scope?.test_context==='prose-v1'?data.note?.replace(/[Tt]est /g,''):data.note);

// Keep the JS and SQLite marker rules in sync. Alias i always denotes inquiries.
// D1 limits each LIKE/GLOB pattern to 50 UTF-8 bytes. The compact Latin
// interval includes two nonletters, so treat × and ÷ as separators first.
const wordField=field=>"lower(replace(replace(coalesce("+field+",''),'×',' '),'÷',' '))";
export const unmarkedSQL=(...fields)=>fields.flatMap(field=>['retest','test','reg'].map(label=>
 "(' '||"+wordField(field)+"||' ') NOT GLOB '*[^a-zÀ-ž0-9]"+label+"[^a-zÀ-ž]*'")).join(' AND ');
const context="coalesce(json_extract(CASE WHEN json_valid(i.scope_json) THEN i.scope_json END,'$.test_context'),'')";
const note="CASE WHEN "+context+"='prose-v1' THEN replace(replace(i.note,'test ',''),'Test ','') ELSE i.note END";
const mailbox="substr(i.email,1,instr(i.email||'@','@')-1)";
export const noTest="("+context+"<>'qa-v1' AND "+unmarkedSQL('i.name',note,mailbox)+")";
