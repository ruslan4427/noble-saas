-- Spec 003 addendum-women §5: summary of the friends test. READ-ONLY, run any time in the Supabase SQL Editor.
-- Each query is independent. A "run" = one opening of the helper (run_id). No personal data is in the table.

-- 1) Funnel: how many runs reached each step (in flow order), split men / women (catalogue at that event).
WITH steps(event, ord) AS (VALUES ('open',1),('test_ok',2),('catalog_pick',3),('consent_ok',4),('photo_ok',5),('hair_done',6),('path_pick',7),
  ('style_pick',8),('generate_start',9),('generate_done',10),('like',11),('save',12),('attach',13),('feedback',14))
SELECT s.ord, s.event, count(DISTINCT e.run_id) AS runs,
  count(DISTINCT e.run_id) FILTER (WHERE e.catalog = 'men') AS men, count(DISTINCT e.run_id) FILTER (WHERE e.catalog = 'women') AS women
FROM steps s LEFT JOIN public.ai_test_events e ON e.event = s.event
GROUP BY s.ord, s.event ORDER BY s.ord;

-- 2) Where people left: the last step of runs that never sent feedback.
WITH last AS (
  SELECT DISTINCT ON (run_id) run_id, event, at_step, catalog FROM public.ai_test_events ORDER BY run_id, created_at DESC, id DESC
), fb AS (SELECT DISTINCT run_id FROM public.ai_test_events WHERE event = 'feedback')
SELECT COALESCE(l.at_step, l.event) AS left_at, l.catalog, count(*) AS runs
FROM last l WHERE l.run_id NOT IN (SELECT run_id FROM fb)
GROUP BY 1, 2 ORDER BY runs DESC;

-- 3) Time: how long the step BEFORE each event took (median / p90, seconds).
SELECT event, count(*) AS n,
  round((percentile_cont(0.5) WITHIN GROUP (ORDER BY ms_in_step) / 1000)::numeric, 1) AS median_s,
  round((percentile_cont(0.9) WITHIN GROUP (ORDER BY ms_in_step) / 1000)::numeric, 1) AS p90_s
FROM public.ai_test_events WHERE ms_in_step IS NOT NULL AND event NOT IN ('open')
GROUP BY event ORDER BY median_s DESC;

-- 4) Generations: outcome and time (generate_done.ms_in_step = waiting time of that try).
SELECT catalog, outcome, count(*) AS n, round((avg(ms_in_step) / 1000)::numeric, 1) AS avg_s
FROM public.ai_test_events WHERE event = 'generate_done' GROUP BY 1, 2 ORDER BY 1, n DESC;

-- 5) Liked or not, by catalogue and style (card_id is set for example cards).
SELECT catalog, COALESCE(card_id, '(words / reference)') AS style,
  count(*) FILTER (WHERE event = 'like') AS likes, count(*) FILTER (WHERE event = 'dislike') AS dislikes
FROM public.ai_test_events WHERE event IN ('like', 'dislike') GROUP BY 1, 2 ORDER BY likes DESC, dislikes;

-- 6) Ratings: distribution, average, by device and catalogue.
SELECT rating, count(*) FROM public.ai_test_events WHERE event = 'feedback' GROUP BY 1 ORDER BY 1;
SELECT catalog, device, count(*) AS n, round(avg(rating)::numeric, 2) AS avg_rating
FROM public.ai_test_events WHERE event = 'feedback' GROUP BY 1, 2 ORDER BY n DESC;

-- 7) "What was confusing" (free text, already cleaned of contacts), newest first.
SELECT created_at, catalog, device, rating, unclear FROM public.ai_test_events
WHERE event = 'feedback' AND unclear IS NOT NULL ORDER BY created_at DESC;

-- 8) Totals: runs, runs with a result, runs with feedback, by wave.
SELECT wave, count(DISTINCT run_id) AS runs,
  count(DISTINCT run_id) FILTER (WHERE event = 'generate_done' AND outcome = 'shown') AS with_result,
  count(DISTINCT run_id) FILTER (WHERE event = 'feedback') AS with_feedback
FROM public.ai_test_events GROUP BY wave ORDER BY runs DESC;
