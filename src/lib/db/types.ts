// Sinh tự động bởi `npm run db:types` (db/scripts/db-types.mjs) từ DB đã áp db/migrations — không sửa tay.
// CI so file này với DB dựng từ migration; lệch thì chạy lại lệnh trên.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    admin_account_deletion_log: {
      id: string;
      target_user_id: string;
      target_email_masked: string;
      actor_id: string | null;
      actor_email: string;
      reason: string | null;
      deleted_files: number;
      deleted_at: string;
    };
    admin_user: {
      user_id: string;
      note: string | null;
      granted_at: string;
    };
    ai_setting: {
      id: number;
      content_provider: string;
      content_model: string;
      content_effort: string;
      summary_provider: string;
      summary_model: string;
      updated_by: string | null;
      updated_at: string;
      speech_provider: string;
      speech_daily_limit_seconds: number;
      speech_color_thresholds: Json;
    };
    ai_setting_event: {
      id: string;
      actor_id: string | null;
      kind: string;
      from_provider: string | null;
      from_model: string | null;
      to_provider: string;
      to_model: string;
      benchmark_run_id: string | null;
      created_at: string;
    };
    daily_activity: {
      user_id: string;
      date: string;
      minutes: number;
      sentences_shadowed: number;
      lessons_done: number;
      commute_minutes: number;
      commute_seconds: number;
      active_seconds: number;
      last_activity_at: string | null;
      recent_intervals: Json;
    };
    lesson: {
      id: string;
      slug: string;
      title: string;
      topic: string;
      cefr: string;
      accent: string;
      duration_ms: number;
      wpm: number;
      media: Json;
      source: string | null;
      license: string | null;
      status: string;
      version: number;
      created_at: string;
      updated_at: string;
      situation: string | null;
      published_version: number | null;
    };
    lesson_content: {
      lesson_id: string;
      version: number;
      payload: Json;
      created_at: string;
      media: Json | null;
    };
    lesson_progress: {
      user_id: string;
      lesson_id: string;
      step: string;
      position_ms: number;
      listen_passes: number;
      completed_at: string | null;
      updated_at: string;
      content_version: number | null;
    };
    lesson_review: {
      lesson_id: string;
      version: number;
      listened: boolean;
      timing: boolean;
      translation: boolean;
      tests: boolean;
      source_license: boolean;
      no_internal: boolean;
      updated_by: string | null;
      updated_at: string;
    };
    lesson_session_start: {
      id: string;
      user_id: string;
      lesson_id: string;
      source: string;
      started_at: string;
    };
    lesson_status_event: {
      id: number;
      lesson_id: string;
      version: number;
      from_status: string;
      to_status: string;
      actor_id: string | null;
      actor_email: string | null;
      created_at: string;
    };
    listen_pass: {
      id: string;
      user_id: string;
      lesson_id: string;
      content_version: number;
      pass: number;
      captions_used: boolean;
      main_idea_answer: number | null;
      main_idea_correct: boolean | null;
      self_rating: number | null;
      completed_at: string;
    };
    listening_test_result: {
      id: string;
      user_id: string;
      lesson_id: string;
      content_version: number;
      attempt_no: number;
      mcq_score: number | null;
      gap_score: number | null;
      dictation_score: number | null;
      summary_score: number | null;
      overall_score: number;
      error_stats: Json;
      missed_segment_ids: string[];
      missed_details: Json;
      created_at: string;
    };
    phoneme_stat: {
      user_id: string;
      phoneme: string;
      attempts: number;
      avg_score: number;
      updated_at: string;
    };
    placement_attempt: {
      id: string;
      user_id: string;
      goal: string | null;
      daily_minutes: number | null;
      reminder_time: string | null;
      reminder_enabled: boolean;
      timezone: string;
      listening_results: Json;
      speaking_results: Json;
      stopped_early: boolean;
      highest_band: string | null;
      listen_level: string | null;
      speak_level: string | null;
      skipped_speaking: boolean;
      recommended_lesson_slug: string | null;
      completed_at: string | null;
      created_at: string;
      updated_at: string;
    };
    placement_item: {
      id: string;
      band: string;
      lesson_id: string;
      segment_id: string;
      question: string;
      options: Json;
      answer_index: number;
      updated_by: string | null;
      created_at: string;
      updated_at: string;
    };
    profile: {
      user_id: string;
      listen_level: string | null;
      speak_level: string | null;
      goal: string | null;
      daily_minutes: number | null;
      timezone: string;
      reminder_time: string | null;
      created_at: string;
      updated_at: string;
      recording_retention_days: number;
      shadow_blind_require_pass: boolean;
      recording_consent_at: string | null;
      reminder_enabled: boolean;
      onboarding_completed_at: string | null;
      onboarding_fit_feedback: string | null;
    };
    push_subscription: {
      id: string;
      user_id: string;
      endpoint: string;
      p256dh: string;
      auth: string;
      user_agent: string | null;
      created_at: string;
      updated_at: string;
    };
    recording_cleanup_run: {
      id: string;
      started_at: string;
      finished_at: string | null;
      status: string;
      deleted_files: number;
      cleared_rows: number;
      error_message: string | null;
    };
    reminder_log: {
      id: string;
      user_id: string;
      local_date: string;
      target_date: string;
      channel: string;
      status: string;
      is_test: boolean;
      lesson_slug: string | null;
      error_message: string | null;
      created_at: string;
    };
    score_report: {
      id: string;
      attempt_id: string;
      user_id: string;
      reason: string;
      note: string | null;
      created_at: string;
      status: string;
      admin_note: string | null;
      reviewed_by: string | null;
      reviewed_at: string | null;
      phonemes: string[];
    };
    speech_attempt: {
      id: string;
      user_id: string;
      lesson_id: string;
      segment_id: string;
      mode: string;
      audio_path: string | null;
      overall: number | null;
      accuracy: number | null;
      fluency: number | null;
      completeness: number | null;
      prosody: number | null;
      words: Json | null;
      raw: Json | null;
      created_at: string;
      audio_expires_at: string | null;
    };
    speech_usage_log: {
      id: string;
      user_id: string;
      usage_date: string;
      provider: string;
      audio_seconds: number;
      latency_ms: number | null;
      status: string;
      created_at: string;
    };
    summary_attempt: {
      id: string;
      user_id: string;
      lesson_id: string;
      text: string;
      lang: string;
      score: number | null;
      rubric: Json | null;
      feedback: Json | null;
      model: string | null;
      created_at: string;
    };
    summary_benchmark_run: {
      id: string;
      actor_id: string | null;
      provider: string;
      model: string;
      status: string;
      total_cases: number;
      completed_cases: number;
      runs_per_case: number;
      avg_score: number | null;
      max_diff: number | null;
      p95_latency_ms: number | null;
      schema_errors: number;
      passed: boolean;
      results: Json | null;
      error_message: string | null;
      started_at: string;
      finished_at: string | null;
    };
    summary_grade_log: {
      id: string;
      provider: string;
      model: string;
      status: string;
      latency_ms: number;
      attempts: number;
      created_at: string;
    };
    test_attempt: {
      id: string;
      user_id: string;
      lesson_id: string;
      type: string;
      answers: Json;
      score: number;
      created_at: string;
    };
    vn_error_rule: {
      id: string;
      match: Json;
      title_vi: string;
      explain_vi: string;
      tip_vi: string;
      drill_segment_ids: string[];
      slug: string;
      status: string;
      minimal_pairs: Json;
      drills: Json;
      priority: number;
      approved_by: string | null;
      approved_at: string | null;
      updated_by: string | null;
      created_at: string;
      updated_at: string;
    };
    vn_error_rule_match_log: {
      id: string;
      rule_id: string;
      matched_at: string;
    };
    vocab_item: {
      id: string;
      user_id: string;
      term: string;
      lesson_id: string | null;
      segment_id: string | null;
      ease: number;
      interval_days: number;
      due_at: string;
      created_at: string;
      content_version: number | null;
      context_text: string | null;
      start_ms: number | null;
      end_ms: number | null;
      ipa: string | null;
      meaning_vi: string | null;
      meaning_source: string | null;
    };
    vocab_lookup_cache: {
      lesson_id: string;
      content_version: number;
      segment_id: string;
      term_key: string;
      ipa: string;
      meaning_vi: string;
      meaning_source: string;
      provider_model: string;
      expires_at: string;
      updated_at: string;
    };
    vocab_lookup_count: {
      lesson_id: string;
      term_key: string;
      display_term: string;
      lookup_count: number;
    };
    vocab_lookup_dedup: {
      request_hash: string;
      expires_at: string;
    };
    vocab_lookup_quota: {
      user_id: string;
      bucket: string;
      miss_count: number;
    };
  };
  auth: {
    email_tokens: {
      id: string;
      email: string;
      code_hash: string;
      link_hash: string;
      attempts: number;
      expires_at: string;
      consumed_at: string | null;
      created_at: string;
      request_ip_hash: string | null;
    };
    identities: {
      id: string;
      user_id: string;
      provider: string;
      provider_user_id: string;
      email: string | null;
      created_at: string;
      last_sign_in_at: string | null;
    };
    sessions: {
      id: string;
      user_id: string;
      token_hash: string;
      created_at: string;
      last_seen_at: string;
      expires_at: string;
      user_agent: string | null;
    };
    users: {
      id: string;
      email: string;
      email_confirmed_at: string | null;
      last_sign_in_at: string | null;
      created_at: string;
      updated_at: string;
    };
  };
};

/** Kiểu một dòng của bảng trong schema public. */
export type Tables<T extends keyof Database["public"]> = Database["public"][T];
