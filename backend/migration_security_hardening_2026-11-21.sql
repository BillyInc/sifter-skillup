-- ============================================================================
-- migration_security_hardening_2026-11-21.sql: database access rules for skillup_dev
-- PROPOSED, NOT APPLIED. Prepared for review; do not run until the owner approves.
-- Idempotent: safe to run again. No row is read, changed or deleted.
-- ============================================================================
--
-- Rule
--   The application reaches its data through the FastAPI backend, which uses service_role.
--   Tables, views and functions that only the backend uses belong to service_role alone.
--   Many files already say so for the objects they create; this one says it once for all.
--
-- What it does
--   1. and 2. SECURITY DEFINER functions: no execute for PUBLIC, anon or authenticated.
--      The ones the backend calls are granted to service_role.
--   3. Server-only tables: ENABLE ROW LEVEL SECURITY and REVOKE ALL FROM anon, authenticated.
--   4. Server-only views: REVOKE ALL FROM anon, authenticated.
--   5. Tables that already have policies: ENABLE ROW LEVEL SECURITY where a file left it off.
--   An object that does not exist is skipped (to_regclass / pg_proc).
--
-- What it does not do
--   It grants no table access to service_role: that is part of the project's API settings.
--   Tables with policies, and the tables behind the community feed query (posts, users,
--   post_likes), keep the grants they have. The list is printed by the script below.
--
-- When
--   Last: after every other migration and seed. It acts on objects that already exist. Run it
--   again after any file that recreates a view or changes a table's row-level security, such as
--   supabase-schema.sql, migration_v2_atomic.sql or migration_student_pipeline_live.sql.
--   The place is recorded in backend/MIGRATION_RUNBOOK.md and backend/migrate/manifest.toml.
--
-- Source
--   The body is printed by backend/scripts/audit_db_security.py:
--     python backend/scripts/audit_db_security.py --exclude migration_security_hardening_2026-11-21.sql --emit-sql
--
-- After applying
--   Run docs/ops/rls-state-check-2026-11-27.sql (read-only) and compare it with the lists here.
--
-- Rollback
--   No data changes. Restore one object's earlier setting with GRANT ... TO <role> or
--   ALTER TABLE ... DISABLE ROW LEVEL SECURITY, only when a caller is proven to need it.
-- ============================================================================

BEGIN;

-- Part 1. SECURITY DEFINER functions the backend calls: execute for service_role only.
-- Matched by name in pg_proc, so every signature is covered and absent ones are skipped.
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT p.oid::regprocedure AS sig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'skillup_dev'
          AND p.prosecdef
          AND p.proname = ANY (ARRAY[
        'append_user_level_progress',
        'decrement_feed_counter',
        'decrement_merch_credits',
        'increment_feed_counter',
        'increment_user_points',
        'touch_user_streak',
        'touch_user_streak_v2',
        'try_award_offline_xp',
        'try_award_offline_xp_idem',
        'try_award_social_xp'
        ])
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
    END LOOP;
END
$$;

-- Part 2. SECURITY DEFINER functions whose own file already sets this rule. Restated here;
-- their service_role grants are left as that file made them.
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT p.oid::regprocedure AS sig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'skillup_dev'
          AND p.prosecdef
          AND p.proname = ANY (ARRAY[
        'clear_learning_interest_snapshot_on_consent_change',
        'get_learning_interest_analytics',
        'get_learning_interest_filter_options',
        'purge_expired_learning_interest_events',
        'snapshot_learning_interest_affiliation_states',
        'sync_learning_interest_active_selection'
        ])
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    END LOOP;
END
$$;

-- Part 3. Server-only tables: row-level security on, no client grants. The backend uses
-- service_role, which is not subject to row-level security.
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'account_deletion_cooldowns',
        'admission_snapshot_version',
        'agg_sim_completions',
        'analytics_events',
        'app_reviews',
        'application_windows',
        'auth_email_codes',
        'bookmark_folders',
        'boss_sessions',
        'bridge_plans',
        'career_guidance_foundations',
        'career_learning_resources',
        'career_role_families',
        'career_role_family_aliases',
        'career_role_family_domains',
        'career_role_family_members',
        'challenge_participants',
        'claim_codes',
        'collection_items',
        'collections',
        'computational_method_evidence',
        'computational_role_subgroup_links',
        'content_flags',
        'course_competitiveness',
        'd078_role_item_contracts',
        'daily_xp_caps',
        'dm_threads',
        'domain_certifications',
        'domain_demand_metrics',
        'domain_overlap',
        'domain_role_work_profiles',
        'domain_roles',
        'domain_source_registry',
        'domain_subgroups',
        'domain_tools',
        'domains',
        'elite_evidence_reviews',
        'elite_pathways',
        'elite_route_edges',
        'enrichment_version',
        'entrepreneurship_domain_coverage',
        'entrepreneurship_entitlement_config',
        'entrepreneurship_evidence_registry',
        'entrepreneurship_institution_engagement',
        'entrepreneurship_role_evidence',
        'entrepreneurship_roles',
        'expert_profiles',
        'feed_interactions',
        'follow_requests',
        'follows',
        'friend_requests',
        'guidance_report_paths',
        'guild_challenges',
        'guild_members',
        'guild_messages',
        'guilds',
        'institution_member_invites',
        'institution_members',
        'institution_verification_submissions',
        'interview_questions',
        'interview_sessions',
        'jamb_programme_domain',
        'jamb_programme_learning_resources',
        'jamb_programme_requirement_sources',
        'jamb_programmes',
        'learning_interest_active_selections',
        'learning_interest_events',
        'mapping_feedback',
        'market_metric_sources',
        'merchandise_orders',
        'national_jamb_floor',
        'opportunities',
        'opportunity_subscriptions',
        'organisations',
        'poll_votes',
        'portfolio_attributions',
        'post_hashtags',
        'post_polls',
        'post_reactions',
        'post_reports',
        'post_user_reactions',
        'programme_abilities',
        'programme_curriculum_outcomes',
        'programme_domain',
        'programme_domain_evidence',
        'programme_mapping',
        'programme_role_score',
        'programme_school_cutoff',
        'programme_subject_option_items',
        'programme_subject_options',
        'programme_subject_requirements',
        'programme_subject_rule_records',
        'programme_theme_guidance',
        'programme_theme_relationships',
        'programmes',
        'project_members',
        'projects',
        'referrals',
        'role_certifications',
        'role_demand_metrics',
        'saved_items',
        'schema_migrations',
        'scholarships',
        'school_aggregate_formula',
        'school_class_subjects',
        'school_programme_requirement_exceptions',
        'school_programme_subject_option_items',
        'school_programme_subject_options',
        'school_programmes',
        'schools',
        'search_aliases',
        'social_shares',
        'starknet_transactions',
        'student_affiliations',
        'student_consent_requests',
        'student_consents',
        'student_entrepreneurship_preferences',
        'student_merge_candidates',
        'student_pathway_choices',
        'student_provision_drafts',
        'student_starting_points',
        'student_subject_choices',
        'student_subject_grade_sets',
        'subject_catalog',
        'sync_log',
        'sync_meta',
        'thread_participants',
        'track_subscriptions',
        'user_badges',
        'user_blocks',
        'user_feedback',
        'user_mutes',
        'user_notes',
        'user_roles',
        'xp_events'
    ]
    LOOP
        IF to_regclass('skillup_dev.' || quote_ident(t)) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE skillup_dev.%I ENABLE ROW LEVEL SECURITY', t);
            EXECUTE format('REVOKE ALL ON TABLE skillup_dev.%I FROM anon, authenticated', t);
        END IF;
    END LOOP;
END
$$;

-- Part 4. Server-only views: no client grants.
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'user_progress',
        'v_cutoffs_by_jamb_programme',
        'v_jamb_programme_details',
        'v_jamb_programme_domain_paths',
        'v_school_jamb_programmes'
    ]
    LOOP
        IF to_regclass('skillup_dev.' || quote_ident(t)) IS NOT NULL THEN
            EXECUTE format('REVOKE ALL ON TABLE skillup_dev.%I FROM anon, authenticated', t);
        END IF;
    END LOOP;
END
$$;

-- Part 5. Tables that already have policies: row-level security on. Their policies and
-- grants stay as they are.
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'badges',
        'challenges',
        'content_cache',
        'feed_items',
        'feedback',
        'merchandise_items',
        'notification_prefs',
        'push_tokens'
    ]
    LOOP
        IF to_regclass('skillup_dev.' || quote_ident(t)) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE skillup_dev.%I ENABLE ROW LEVEL SECURITY', t);
        END IF;
    END LOOP;
END
$$;

COMMIT;
