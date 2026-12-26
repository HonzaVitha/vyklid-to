// The widget remains mandatory. This module only describes errors and recovery UI.
// Cloudflare's documented client errors: https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/
const configurationErrors=new Set(['110100','110110','110200','200100','400020','400021','400070']);
export function verificationFailure(value){
 const code=/^[0-9]{6}$/.test(String(value??''))?String(value):'';
 return {code,retryable:!configurationErrors.has(code),message:configurationErrors.has(code)?
  'Ověření proti spamu není dostupné. Zkuste to později nebo použijte kontaktní e-mail.':
  'Ověření proti spamu se nepodařilo. Údaje zůstávají vyplněné. Ověření můžete zopakovat.'};
}
// A user can retry in the existing form. No automatic retry loop after failure.
// Expired successful tokens are refreshed normally by the widget.
export function verificationOptions({sitekey,language,ready,failure,expired,timeout}){
 return {sitekey,action:'inquiry',language,retry:'never','refresh-expired':'auto','refresh-timeout':'manual',
  callback:token=>{if(typeof token==='string'&&token.length>0)ready();else failure('');},
  'error-callback':code=>failure(code),
  'expired-callback':expired,
  'timeout-callback':timeout};
}
