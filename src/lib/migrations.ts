// Which migrations this build was made with, and whether the database has them
// all. Production ran a week behind main (16–23 December 2026): two migrations
// were missing, Inbox and Review failed, and readiness still said ready. The
// list is checked against prisma/migrations by a test, so a migration added
// without its line here fails CI.
//
// Pure: the readiness route reads _prisma_migrations and passes the rows in.

/** Every folder in prisma/migrations, in order. Add a new migration's folder name here. */
export const MIGRATIONS: readonly string[] = [
  '20260604000000_init',
  '20260604000001_phase3',
  '20260606000000_supersession_fk_and_submission_token',
  '20260606000001_institutional_enquiry',
  '20260607000000_operational_indexes',
  '20260607000001_api_key_prefix',
  '20260610000000_system_user_role',
  '20260617000000_add_password_reset_token',
  '20260617000001_add_totp',
  '20260619000000_add_extraction_language_quality',
  '20260619000001_add_record_staleness',
  '20260619000002_add_verifier_auditor',
  '20260619000003_add_record_access_log',
  '20260619000004_add_webhooks',
  '20260619000005_add_upload_token_and_sso',
  '20260619000006_add_integration_credentials',
  '20260620000000_add_shared_export',
  '20260620000001_add_document_class',
  '20260620000002_add_review_digest_notification',
  '20260620000003_add_inbound_request',
  '20260701000000_add_confidence_posterior_and_ground_truth',
  '20260702000000_add_calibration_metrics',
  '20260702000001_add_merkle_root',
  '20260702000002_add_entity_link',
  '20260703000000_add_property_graph',
  '20260706000000_add_ground_truth_information_gain',
  '20260707000000_add_two_factor_verification_nonce',
  '20260709100000_add_user_is_platform_admin',
  '20260709120000_hash_public_tokens_and_sso_nonce',
  '20260709140000_api_key_scope_expiry_ip',
  '20260710090000_add_entity_plan_tier',
  '20260720120000_add_extractor_version',
  '20260720130000_add_accuracy_monitor',
  '20260720150000_add_buyer_signal',
  '20260804120000_add_data_governance',
  '20260807190000_reconcile_schema_drift',
  '20260808100000_document_status_withdrawn',
  '20260808120000_two_factor_pending_secret',
  '20260808130000_audit_entry_sequence',
  '20260808140000_grant_field_scope',
  '20260808150000_cross_validation_record_pair',
  '20260808160000_benchmark_privacy_and_unit_key',
  '20260809120000_extraction_truncation_flag',
  '20260810120000_foreign_chain_seal',
  '20260813090000_add_entity_cbam_jurisdiction',
  '20260813100000_add_cbam_case_link',
  '20260919100000_cbam_handoff_resume',
  '20260919110000_ingest_operation',
  '20260919120000_share_record_snapshot',
  '20260919130000_email_verification',
  '20260927100000_share_is_snapshot',
  '20260927110000_handoff_needs_input',
  '20260927110100_document_auto_accepted_at',
  '20260927120000_entity_cbam_enabled',
  '20260927130000_cbam_verification_statement',
  '20260929000000_pilot_enquiry',
  '20260929090000_cbam_narrative',
  '20261107000000_revoke_data_api_grants',
  '20261107120000_dispute_answers',
  '20261109000000_enable_row_level_security',
  '20261210000000_typed_records',
  '20261214000000_fact_money_needs_currency',
  '20261215000000_layout_mapping',
  '20261216000000_document_content_hash',
  '20261217000000_email_not_accepted_notification',
  '20261218000000_share_fact_ids',
]

export interface AppliedMigration {
  migration_name: string
  finished_at: Date | string | null
  rolled_back_at: Date | string | null
}

export type MigrationsCheck =
  { ok: true; warning?: string } | { ok: false; missing: string[]; detail: string }

const UNREADABLE = 'The migrations table could not be read, so it was not compared.'

/**
 * Not ok when the database lacks a migration this build needs: the screens
 * that use it fail. A migration that failed part-way or was rolled back counts
 * as missing. A table that cannot be read is a warning, not a failure: the
 * database check already says whether the database answers.
 */
export function migrationsCheck(rows: AppliedMigration[] | null): MigrationsCheck {
  if (!rows || rows.length === 0) return { ok: true, warning: UNREADABLE }
  const done = new Set(rows.filter(r => r.finished_at && !r.rolled_back_at).map(r => r.migration_name))
  const missing = MIGRATIONS.filter(m => !done.has(m))
  if (missing.length === 0) return { ok: true }
  return {
    ok: false,
    missing,
    detail: `The database is missing ${missing.length} migration(s) this deployment needs. From an up-to-date main, run: npm run migrate:deploy`,
  }
}
