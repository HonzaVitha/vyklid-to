// D1 copies only. Never read or log the image, the address or the inquiry ID.
// The operator notification is the only message that uses the attached JPEGs.
// A review may still release the inquiry and create its operator notification.
const expired = `
 SELECT i.id, i.created_at,
  CASE WHEN (i.spam_state='rejected' AND o.inquiry_id IS NULL)
    OR (i.spam_state='clear' AND datetime(o.sent_at) IS NOT NULL
        AND o.needs_review=0 AND o.ambiguous=0)
   THEN 1 ELSE 0 END AS removable
 FROM inquiries i
 LEFT JOIN notification_outbox o ON o.inquiry_id=i.id AND o.kind='operator'
 WHERE i.created_at <= datetime('now','-30 days')
   AND datetime(i.created_at) <= datetime('now','-30 days')
   AND EXISTS(SELECT 1 FROM inquiry_photos p WHERE p.inquiry_id=i.id)`;

// The eligibility check and removal are a single statement. Limit by inquiry
// so a large backlog never splits an attachment set or causes an unbounded write.
export async function retainPhotos(db,mode){
 if(!db||!['audit','delete'].includes(mode))return null;
 let removed=0;
 if(mode==='delete'){
  const result=await db.prepare(`DELETE FROM inquiry_photos WHERE inquiry_id IN (
   SELECT id FROM (${expired}) WHERE removable=1 ORDER BY created_at,id LIMIT 10
  )`).run();
  removed=result.meta?.changes;
  if(!Number.isSafeInteger(removed)||removed<0)throw Error('photo_retention_count_unavailable');
 }
 const {ready,held}=await db.prepare(`SELECT
  COUNT(CASE WHEN e.removable=1 THEN 1 END) AS ready,
  COUNT(CASE WHEN e.removable=0 THEN 1 END) AS held
  FROM (${expired}) e JOIN inquiry_photos p ON p.inquiry_id=e.id`).first();
 return {mode,removed,ready,held};
}
