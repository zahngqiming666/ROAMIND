import {fail} from './core.js';
import {sharedMomentSql} from './journey-core.js';
export function momentKindFilter(kind){
 if(!kind||kind==='all')return {sql:'',args:[]};
 if(kind==='text')return {sql:" AND json_array_length(media_ids)=0 AND trim(text)<>''",args:[]};
 if(!['image','audio','video'].includes(kind))fail(422,'MOMENT_KIND','请选择有效的记录类型');
 return {sql:" AND EXISTS(SELECT 1 FROM json_each(moments.media_ids) link JOIN journey_media media ON media.id=link.value WHERE media.mime LIKE ? AND media.status='ready' AND media.deleted_at IS NULL)",args:[kind+'/%']};
}
// Only journeys already authorized by /journeys reach this batch projection.
// Covers use the exact Moment visibility rule, never a cached public photograph.
export async function attachJourneyGallery(c,items){
 if(!items.length)return items;
 const ids=items.map(x=>x.id),marks=ids.map(()=>'?').join(',');
 const visible=`m.journey_id IN (${marks}) AND m.deleted_at IS NULL AND (m.author_id=? OR ${sharedMomentSql('m')})`;
 const counts=await c.all(`SELECT m.journey_id,count(*) total FROM moments m WHERE ${visible} GROUP BY m.journey_id`,...ids,c.user.id);
 const covers=await c.all(`WITH visible_images AS (
 SELECT m.journey_id,a.id,'image' AS kind,a.mime,MAX(m.created_at) latest FROM moments m
 JOIN json_each(m.media_ids) link JOIN journey_media a ON a.id=link.value
 WHERE ${visible} AND a.mime LIKE 'image/%' AND a.status='ready' AND a.deleted_at IS NULL
 GROUP BY m.journey_id,a.id
 ),ranked AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY journey_id ORDER BY latest DESC,id DESC) position FROM visible_images)
 SELECT journey_id,id,kind,mime FROM ranked WHERE position<=3 ORDER BY journey_id,position`,...ids,c.user.id);
 const total=new Map(counts.map(x=>[x.journey_id,x.total])),images=new Map();
 for(const {journey_id,...media} of covers){if(!images.has(journey_id))images.set(journey_id,[]);images.get(journey_id).push(media);}
 return items.map(item=>({...item,visible_moment_count:total.get(item.id)||0,cover_media:images.get(item.id)||[]}));
}

