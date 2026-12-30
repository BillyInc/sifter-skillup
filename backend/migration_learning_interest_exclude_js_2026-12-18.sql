-- PROPOSED, NOT APPLIED.
-- Optional JS1-JS3 exclusion for the learning-interest aggregate and filter-options
-- RPCs. Adds p_exclude_js BOOLEAN DEFAULT FALSE (last parameter) to
-- skillup_dev.get_learning_interest_analytics and
-- skillup_dev.get_learning_interest_filter_options. With p_exclude_js = TRUE an
-- event or current-selection row is left out when its recorded learner_stage is a
-- JS label (js, js1-js3, "JSS 1A", "Basic 7-9", ...) OR its learner has a
-- student_starting_points.user_type of js1, js2 or js3, so a mislabelled stage
-- cannot let a JS learner through. With the default FALSE the behaviour is the
-- 2026-10-28 behaviour unchanged.
--
-- Why: only secondary school owners may see JS1-JS3 (CLAUDE.md). The backend
-- (learning_analytics_routes.py) already refuses JS stage filters and strips JS
-- stage options for any other scope, and no longer captures JS learners at all.
-- Events captured BEFORE that change, and events whose JS status is only visible
-- through a school affiliation that is not a secondary school, still sit in the
-- RPC cohort. This migration is the database half of that boundary.
--
-- NOT CALLED YET: the Python backend does NOT pass p_exclude_js, because this file
-- is unapplied. Wiring `p_exclude_js = not _scope_allows_js(...)` into
-- _aggregate / learning_interest_filter_options is a follow-up for after this
-- migration has been applied and verified.
--
-- Signature change: the previous 16-argument analytics function and 5-argument
-- options function are dropped first. Leaving them would create ambiguous
-- overloads for PostgREST named-argument calls. Both are re-created from the
-- 2026-10-28 definitions with only the p_exclude_js predicate added, and the
-- REVOKE/GRANT to service_role is re-issued.
--
-- ORDER: apply AFTER migration_learning_interest_analytics_2026-10-26.sql,
-- migration_learning_interest_current_selections_2026-10-28.sql and
-- migration_js_user_types_2026-12-17.sql (js1-js3 in student_starting_points).
-- Needs student_starting_points(user_id, user_type); an index on those columns may
-- be worth checking before applying. Manual-only: apply with the SQL Editor or
-- psql, never from local code.
BEGIN;

DROP FUNCTION IF EXISTS skillup_dev.get_learning_interest_analytics(
    TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
);
DROP FUNCTION IF EXISTS skillup_dev.get_learning_interest_filter_options(
    TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION skillup_dev.get_learning_interest_analytics(
    p_since TIMESTAMPTZ,
    p_until TIMESTAMPTZ,
    p_school_id UUID DEFAULT NULL,
    p_affiliation_school_id UUID DEFAULT NULL,
    p_entity_type TEXT DEFAULT NULL,
    p_domain_id TEXT DEFAULT NULL,
    p_area_id TEXT DEFAULT NULL,
    p_programme_id TEXT DEFAULT NULL,
    p_institution_id TEXT DEFAULT NULL,
    p_role_id TEXT DEFAULT NULL,
    p_method_id TEXT DEFAULT NULL,
    p_design_id TEXT DEFAULT NULL,
    p_learner_stage TEXT DEFAULT NULL,
    p_state TEXT DEFAULT NULL,
    p_item_type TEXT DEFAULT NULL,
    p_item_id TEXT DEFAULT NULL,
    p_exclude_js BOOLEAN DEFAULT FALSE
) RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = skillup_dev, pg_temp
AS $$
WITH event_cohort AS (
    SELECT e.* FROM skillup_dev.learning_interest_events e
    WHERE (p_school_id IS NULL OR e.affiliation_school_ids @> ARRAY[p_school_id])
      AND (p_affiliation_school_id IS NULL OR e.affiliation_school_ids @> ARRAY[p_affiliation_school_id])
      AND (NOT p_exclude_js OR (
            regexp_replace(lower(COALESCE(e.learner_stage, '')), '[^a-z0-9]', '', 'g') !~ '^(js|junior|basic[789])'
            AND NOT EXISTS (SELECT 1 FROM skillup_dev.student_starting_points sp
                            WHERE sp.user_id = e.user_id AND sp.user_type IN ('js1', 'js2', 'js3'))))
), filtered AS (
    SELECT c.* FROM event_cohort c
    WHERE occurred_at >= p_since AND occurred_at < p_until
      AND (p_entity_type IS NULL OR entity_type = p_entity_type)
      AND (p_domain_id IS NULL OR domain_id = p_domain_id)
      AND (p_area_id IS NULL OR area_id = p_area_id)
      AND (p_programme_id IS NULL OR programme_id = p_programme_id)
      AND (p_institution_id IS NULL OR institution_id = p_institution_id)
      AND (p_role_id IS NULL OR role_id = p_role_id)
      AND (p_method_id IS NULL OR p_method_id = ANY(method_ids))
      AND (p_design_id IS NULL OR p_design_id = ANY(design_ids))
      AND (p_learner_stage IS NULL OR learner_stage = p_learner_stage)
      AND (p_state IS NULL OR affiliation_states @> ARRAY[upper(trim(p_state))])
      AND (p_item_id IS NULL OR
           (p_item_type = 'route_pattern' AND route_key = p_item_id) OR
           (p_item_type IS DISTINCT FROM 'route_pattern' AND entity_id = p_item_id
             AND (p_item_type IS NULL OR entity_type = p_item_type)))
), previous_filtered AS (
    SELECT c.* FROM event_cohort c
    WHERE occurred_at >= p_since - (p_until - p_since) AND occurred_at < p_since
      AND (p_entity_type IS NULL OR entity_type = p_entity_type)
      AND (p_domain_id IS NULL OR domain_id = p_domain_id)
      AND (p_area_id IS NULL OR area_id = p_area_id)
      AND (p_programme_id IS NULL OR programme_id = p_programme_id)
      AND (p_institution_id IS NULL OR institution_id = p_institution_id)
      AND (p_role_id IS NULL OR role_id = p_role_id)
      AND (p_method_id IS NULL OR p_method_id = ANY(method_ids))
      AND (p_design_id IS NULL OR p_design_id = ANY(design_ids))
      AND (p_learner_stage IS NULL OR learner_stage = p_learner_stage)
      AND (p_state IS NULL OR affiliation_states @> ARRAY[upper(trim(p_state))])
      AND (p_item_id IS NULL OR
           (p_item_type = 'route_pattern' AND route_key = p_item_id) OR
           (p_item_type IS DISTINCT FROM 'route_pattern' AND entity_id = p_item_id
             AND (p_item_type IS NULL OR entity_type = p_item_type)))
), current_cohort AS (
    SELECT a.* FROM skillup_dev.learning_interest_active_selections a
    JOIN skillup_dev.users u ON u.id = a.user_id
    WHERE u.settings #>> '{legalAcceptance,termsVersion}' = '2026-10-29.1'
      AND u.settings #>> '{legalAcceptance,privacyVersion}' = '2026-10-29.1'
      AND u.settings #>> '{legalAcceptance,analyticsConsent}' = 'true'
      AND COALESCE(u.is_deleted, FALSE) = FALSE
      AND (p_school_id IS NULL OR a.affiliation_school_ids @> ARRAY[p_school_id])
      AND (p_affiliation_school_id IS NULL OR a.affiliation_school_ids @> ARRAY[p_affiliation_school_id])
      AND (NOT p_exclude_js OR (
            regexp_replace(lower(COALESCE(a.learner_stage, '')), '[^a-z0-9]', '', 'g') !~ '^(js|junior|basic[789])'
            AND NOT EXISTS (SELECT 1 FROM skillup_dev.student_starting_points sp
                            WHERE sp.user_id = a.user_id AND sp.user_type IN ('js1', 'js2', 'js3'))))
), current_filtered AS (
    SELECT c.* FROM current_cohort c
    WHERE (p_entity_type IS NULL OR entity_type = p_entity_type)
      AND (p_domain_id IS NULL OR domain_id = p_domain_id)
      AND (p_area_id IS NULL OR area_id = p_area_id)
      AND (p_programme_id IS NULL OR programme_id = p_programme_id)
      AND (p_institution_id IS NULL OR institution_id = p_institution_id)
      AND (p_role_id IS NULL OR role_id = p_role_id)
      AND (p_method_id IS NULL OR p_method_id = ANY(method_ids))
      AND (p_design_id IS NULL OR p_design_id = ANY(design_ids))
      AND (p_learner_stage IS NULL OR learner_stage = p_learner_stage)
      AND (p_state IS NULL OR affiliation_states @> ARRAY[upper(trim(p_state))])
      AND (p_item_id IS NULL OR
           (p_item_type = 'route_pattern' AND route_key = p_item_id) OR
           (p_item_type IS DISTINCT FROM 'route_pattern' AND entity_id = p_item_id
             AND (p_item_type IS NULL OR entity_type = p_item_type)))
), event_rows AS (
    SELECT entity_type, entity_id,
           (array_agg(entity_label ORDER BY event_order DESC))[1] AS event_label,
           count(DISTINCT user_id) FILTER (WHERE event_type = 'selection_added')::INTEGER AS learners,
           count(*) FILTER (WHERE event_type = 'selection_added')::INTEGER AS additions,
           count(*) FILTER (WHERE event_type = 'selection_removed')::INTEGER AS removals,
           count(DISTINCT route_key) FILTER (WHERE event_type = 'selection_added')::INTEGER AS selected_contexts,
           (array_agg(route_label ORDER BY event_order DESC) FILTER (WHERE route_label <> ''))[1] AS event_context
    FROM filtered GROUP BY entity_type, entity_id
), current_rows AS (
    SELECT entity_type, entity_id,
           (array_agg(entity_label ORDER BY updated_at DESC))[1] AS current_label,
           count(DISTINCT user_id)::INTEGER AS currently_selected_learners,
           count(DISTINCT selection_scope_key)::INTEGER AS current_contexts,
           (array_agg(route_label ORDER BY updated_at DESC) FILTER (WHERE route_label <> ''))[1] AS current_context
    FROM current_filtered GROUP BY entity_type, entity_id
), item_keys AS (
    SELECT entity_type, entity_id FROM event_rows
    UNION SELECT entity_type, entity_id FROM current_rows
), top_rows AS (
    SELECT k.entity_type, k.entity_id,
           COALESCE(cr.current_label, er.event_label) AS entity_label,
           COALESCE(cr.currently_selected_learners, 0)::INTEGER AS currently_selected_learners,
           COALESCE(cr.current_contexts, 0)::INTEGER AS current_contexts,
           COALESCE(er.learners, 0)::INTEGER AS learners,
           COALESCE(er.additions, 0)::INTEGER AS additions,
           COALESCE(er.removals, 0)::INTEGER AS removals,
           COALESCE(er.selected_contexts, 0)::INTEGER AS selected_contexts,
           COALESCE(cr.current_context, er.event_context) AS latest_context
    FROM item_keys k
    LEFT JOIN event_rows er USING (entity_type, entity_id)
    LEFT JOIN current_rows cr USING (entity_type, entity_id)
    ORDER BY COALESCE(cr.currently_selected_learners, 0) DESC,
             COALESCE(er.learners, 0) DESC, entity_label
    LIMIT 100
), top_routes AS (
    SELECT route_key, (array_agg(route_label ORDER BY event_order DESC))[1] AS route_label,
           count(DISTINCT user_id)::INTEGER AS learners,
           count(*) FILTER (WHERE event_type = 'selection_added')::INTEGER AS additions
    FROM filtered WHERE event_type = 'selection_added' AND route_label <> ''
    GROUP BY route_key ORDER BY learners DESC, additions DESC, route_label LIMIT 50
), route_totals AS (
    SELECT count(*)::INTEGER AS combinations FROM (
        SELECT route_key FROM filtered WHERE event_type = 'selection_added' AND route_label <> '' GROUP BY route_key
    ) distinct_routes
), current_route_totals AS (
    SELECT count(DISTINCT selection_scope_key)::INTEGER AS combinations,
           count(DISTINCT route_key) FILTER (WHERE route_label <> '')::INTEGER AS route_patterns
    FROM current_filtered
), top_current_routes AS (
    SELECT route_key,
           (array_agg(route_label ORDER BY updated_at DESC))[1] AS route_label,
           count(DISTINCT user_id)::INTEGER AS currently_selected_learners,
           count(DISTINCT selection_scope_key)::INTEGER AS selection_contexts
    FROM current_filtered
    WHERE route_label <> ''
    GROUP BY route_key
    ORDER BY currently_selected_learners DESC, selection_contexts DESC, route_label
    LIMIT 50
), daily AS (
    SELECT (occurred_at AT TIME ZONE 'UTC')::DATE AS day,
           count(*) FILTER (WHERE event_type = 'selection_added')::INTEGER AS additions_raw,
           count(*) FILTER (WHERE event_type = 'selection_removed')::INTEGER AS removals_raw,
           count(DISTINCT user_id) FILTER (WHERE event_type = 'selection_added')::INTEGER AS learners_raw
    FROM filtered GROUP BY 1
), safe_daily AS (
    SELECT series.day::DATE AS day, COALESCE(daily.additions_raw, 0)::INTEGER AS additions,
           COALESCE(daily.removals_raw, 0)::INTEGER AS removals,
           COALESCE(daily.learners_raw, 0)::INTEGER AS learners
    FROM generate_series((p_since AT TIME ZONE 'UTC')::DATE,
        ((p_until - INTERVAL '1 microsecond') AT TIME ZONE 'UTC')::DATE, INTERVAL '1 day') AS series(day)
    LEFT JOIN daily ON daily.day = series.day::DATE
), totals AS (
    SELECT count(DISTINCT user_id) FILTER (WHERE event_type = 'selection_added')::INTEGER AS learners,
           count(DISTINCT user_id) FILTER (WHERE event_type = 'selection_removed')::INTEGER AS learners_removed,
           count(*) FILTER (WHERE event_type = 'selection_added')::INTEGER AS additions,
           count(*) FILTER (WHERE event_type = 'selection_removed')::INTEGER AS removals
    FROM filtered
), current_totals AS (
    SELECT count(DISTINCT user_id)::INTEGER AS learners FROM current_filtered
), previous_totals AS (
    SELECT count(DISTINCT user_id) FILTER (WHERE event_type = 'selection_added')::INTEGER AS learners,
           count(DISTINCT user_id) FILTER (WHERE event_type = 'selection_removed')::INTEGER AS learners_removed,
           count(*) FILTER (WHERE event_type = 'selection_added')::INTEGER AS additions,
           count(*) FILTER (WHERE event_type = 'selection_removed')::INTEGER AS removals
    FROM previous_filtered
)
SELECT jsonb_build_object(
    'scope', CASE WHEN p_school_id IS NULL THEN 'platform' ELSE 'school' END,
    'updated_at', now(),
    'activity_window', jsonb_build_object('since', p_since, 'until', p_until),
    'learners_who_added', totals.learners,
    'learners_who_removed', totals.learners_removed,
    'currently_selected_learners', current_totals.learners,
    'currently_selected_contexts', current_route_totals.combinations,
    'currently_selected_route_patterns', current_route_totals.route_patterns,
    'selection_additions', totals.additions,
    'selection_removals', totals.removals,
    'route_combinations_total', route_totals.combinations,
    'previous_period', jsonb_build_object(
        'since', p_since - (p_until - p_since), 'until', p_since,
        'learners_who_added', previous_totals.learners,
        'learners_who_removed', previous_totals.learners_removed,
        'selection_additions', previous_totals.additions,
        'selection_removals', previous_totals.removals
    ),
    'top_selections', COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM top_rows t), '[]'::JSONB),
    'top_current_routes', COALESCE((SELECT jsonb_agg(to_jsonb(r)) FROM top_current_routes r), '[]'::JSONB),
    'top_routes', COALESCE((SELECT jsonb_agg(to_jsonb(r)) FROM top_routes r), '[]'::JSONB),
    'daily_activity', COALESCE((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.day) FROM safe_daily d), '[]'::JSONB)
)
FROM totals CROSS JOIN current_totals CROSS JOIN previous_totals CROSS JOIN route_totals CROSS JOIN current_route_totals;
$$;

REVOKE ALL ON FUNCTION skillup_dev.get_learning_interest_analytics(
    TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION skillup_dev.get_learning_interest_analytics(
    TIMESTAMPTZ, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN
) TO service_role;

CREATE OR REPLACE FUNCTION skillup_dev.get_learning_interest_filter_options(
    p_since TIMESTAMPTZ, p_until TIMESTAMPTZ, p_school_id UUID,
    p_query TEXT, p_filter_type TEXT DEFAULT NULL,
    p_exclude_js BOOLEAN DEFAULT FALSE
) RETURNS JSONB
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = skillup_dev, pg_temp
AS $$
WITH scoped_events AS (
    SELECT e.* FROM skillup_dev.learning_interest_events e
    WHERE e.occurred_at >= p_since AND e.occurred_at < p_until
      AND (p_school_id IS NULL OR e.affiliation_school_ids @> ARRAY[p_school_id])
      AND (NOT p_exclude_js OR (
            regexp_replace(lower(COALESCE(e.learner_stage, '')), '[^a-z0-9]', '', 'g') !~ '^(js|junior|basic[789])'
            AND NOT EXISTS (SELECT 1 FROM skillup_dev.student_starting_points sp
                            WHERE sp.user_id = e.user_id AND sp.user_type IN ('js1', 'js2', 'js3'))))
), scoped_current AS (
    SELECT a.* FROM skillup_dev.learning_interest_active_selections a
    JOIN skillup_dev.users u ON u.id = a.user_id
    WHERE u.settings #>> '{legalAcceptance,termsVersion}' = '2026-10-29.1'
      AND u.settings #>> '{legalAcceptance,privacyVersion}' = '2026-10-29.1'
      AND u.settings #>> '{legalAcceptance,analyticsConsent}' = 'true'
      AND COALESCE(u.is_deleted, FALSE) = FALSE
      AND (p_school_id IS NULL OR a.affiliation_school_ids @> ARRAY[p_school_id])
      AND (NOT p_exclude_js OR (
            regexp_replace(lower(COALESCE(a.learner_stage, '')), '[^a-z0-9]', '', 'g') !~ '^(js|junior|basic[789])'
            AND NOT EXISTS (SELECT 1 FROM skillup_dev.student_starting_points sp
                            WHERE sp.user_id = a.user_id AND sp.user_type IN ('js1', 'js2', 'js3'))))
), options_source AS (
    SELECT entity_type AS filter_type, entity_id AS filter_id, entity_label AS filter_label, user_id, occurred_at AS sort_at FROM scoped_events
    UNION ALL SELECT 'route_pattern', route_key, route_label, user_id, occurred_at FROM scoped_events
        WHERE NULLIF(trim(COALESCE(route_label, '')), '') IS NOT NULL
    UNION ALL SELECT 'learner_stage', learner_stage, learner_stage, user_id, occurred_at FROM scoped_events
        WHERE NULLIF(trim(COALESCE(learner_stage, '')), '') IS NOT NULL
    UNION ALL SELECT 'state', state_code, state_code, user_id, occurred_at FROM scoped_events
        CROSS JOIN LATERAL unnest(affiliation_states) AS state_code
    UNION ALL SELECT 'affiliation_school', s.id::TEXT, COALESCE(NULLIF(trim(s.official_name), ''), s.name), scoped_events.user_id, scoped_events.occurred_at
        FROM scoped_events CROSS JOIN LATERAL unnest(scoped_events.affiliation_school_ids) AS affiliation(school_id)
        JOIN skillup_dev.schools s ON s.id = affiliation.school_id
    UNION ALL SELECT entity_type, entity_id, entity_label, user_id, updated_at FROM scoped_current
    UNION ALL SELECT 'route_pattern', route_key, route_label, user_id, updated_at FROM scoped_current
        WHERE NULLIF(trim(COALESCE(route_label, '')), '') IS NOT NULL
    UNION ALL SELECT 'learner_stage', learner_stage, learner_stage, user_id, updated_at FROM scoped_current
        WHERE NULLIF(trim(COALESCE(learner_stage, '')), '') IS NOT NULL
    UNION ALL SELECT 'state', state_code, state_code, user_id, updated_at FROM scoped_current
        CROSS JOIN LATERAL unnest(affiliation_states) AS state_code
    UNION ALL SELECT 'affiliation_school', s.id::TEXT, COALESCE(NULLIF(trim(s.official_name), ''), s.name), scoped_current.user_id, scoped_current.updated_at
        FROM scoped_current CROSS JOIN LATERAL unnest(scoped_current.affiliation_school_ids) AS affiliation(school_id)
        JOIN skillup_dev.schools s ON s.id = affiliation.school_id
), labeled_options AS (
    SELECT filter_type, filter_id, (array_agg(filter_label ORDER BY sort_at DESC))[1] AS filter_label,
           count(DISTINCT user_id)::INTEGER AS learners
    FROM options_source GROUP BY filter_type, filter_id
), ranked AS (
    SELECT filter_type, filter_id, filter_label, learners FROM labeled_options
    WHERE (p_filter_type IS NULL OR filter_type = p_filter_type)
      AND lower(filter_label) LIKE '%' || lower(trim(p_query)) || '%'
    ORDER BY learners DESC, filter_label, filter_type LIMIT 100
)
SELECT jsonb_build_object('options', COALESCE((SELECT jsonb_agg(to_jsonb(ranked)) FROM ranked), '[]'::JSONB));
$$;

REVOKE ALL ON FUNCTION skillup_dev.get_learning_interest_filter_options(TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION skillup_dev.get_learning_interest_filter_options(TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, TEXT, BOOLEAN) TO service_role;

COMMIT;
