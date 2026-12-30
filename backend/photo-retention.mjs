// D1 copies only. Never read or log the image, the address or the inquiry ID.
// The operator notification is the only message that uses the attached JPEGs.
// The age limit applies even to a late release. Delivery refuses expired files.
export function retentionMode(env){
 return env.PHOTO_RETENTION_MODE==='expire-30d' ? 'expire' : 'audit';
}

const expired = `
 SELECT i.id, i.created_at,
  CASE WHEN (i.spam_state='rejected' AND o.inquiry_id IS NULL)
    OR (i.spam_state='clear' AND datetime(o.sent_at) IS NOT NULL
        AND o.needs_review=0 AND o.ambiguous=0)
   THEN 1 ELSE 0 END AS removable
 FROM inquiries i
 LEFT JOIN notification_outbox o ON o.inquiry_id=i.id AND o.kind='operator'
 WHERE julianday(i.created_at) <= julianday('now','-30 days')
   AND EXISTS(SELECT 1 FROM inquiry_photos p WHERE p.inquiry_id=i.id)`;

// The eligibility check and removal are a single statement. Limit by inquiry
// so a large backlog never splits an attachment set or causes an unbounded write.
export async function retainPhotos(db,mode){
 if(!db||!['audit','delete','expire'].includes(mode))return null;
 let removed=0;
 // Keep the conservative 'delete' operation for isolated, delivered-only tests.
 // In the approved live policy expired photos cannot be retried. Preserve all
 // mail rows and review decisions. The batch rolls back both writes on error.
 if(mode==='expire'){
  const oldest=`SELECT id FROM (${expired}) ORDER BY created_at,id LIMIT 10`;
  const [,result]=await db.batch([
   db.prepare(`UPDATE notification_outbox
    SET needs_review=1,last_error=CASE WHEN ambiguous=1 THEN 'ambiguous_delivery_review_required' ELSE 'photo_review_required' END
    WHERE kind='operator' AND sent_at IS NULL AND needs_review=0
     AND inquiry_id IN (${oldest})`),
   db.prepare(`DELETE FROM inquiry_photos WHERE inquiry_id IN (${oldest})
    AND NOT EXISTS(SELECT 1 FROM notification_outbox o WHERE o.inquiry_id=inquiry_photos.inquiry_id
     AND o.kind='operator' AND o.sent_at IS NULL AND o.needs_review=0)`)
  ]);
  removed=result.meta?.changes;
  if(!Number.isSafeInteger(removed)||removed<0)throw Error('photo_retention_count_unavailable');
 }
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
