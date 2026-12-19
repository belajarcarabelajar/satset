-- table achievements
CREATE TABLE achievements (
    id TEXT PRIMARY KEY NOT NULL,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    icon_name TEXT NOT NULL,
    category TEXT NOT NULL,
    threshold INTEGER NOT NULL,
    xp_reward INTEGER,
    rarity TEXT NOT NULL,
    created_at TEXT,
    target_stat TEXT
);

-- table active_api_keys
CREATE TABLE active_api_keys (
    id TEXT,
    user_id TEXT,
    name TEXT,
    created_at TEXT,
    last_used_at TEXT,
    revoked INTEGER,
    token_hash TEXT,
    token_preview TEXT,
    expires_at TEXT
);

-- table admin_slow_queries
CREATE TABLE admin_slow_queries (
    calls INTEGER,
    total_time_sec REAL,
    avg_time_ms REAL,
    max_time_ms REAL,
    query TEXT
);

-- table agent_inbox
CREATE TABLE agent_inbox (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    api_key_id TEXT NOT NULL,
    inbox_key_id TEXT NOT NULL,
    envelope TEXT NOT NULL,
    byte_size INTEGER NOT NULL,
    created_at TEXT NOT NULL
);

-- table ai_cache
CREATE TABLE ai_cache (
    id TEXT PRIMARY KEY NOT NULL,
    cache_key TEXT NOT NULL,
    result TEXT NOT NULL,
    created_at TEXT,
    updated_at TEXT,
    user_id TEXT NOT NULL,
    expires_at TEXT
);

-- table api_key_rate
CREATE TABLE api_key_rate (
    api_key_id TEXT PRIMARY KEY NOT NULL,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL
);

-- table api_keys
CREATE TABLE api_keys (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_used_at TEXT,
    revoked INTEGER NOT NULL,
    token_hash TEXT NOT NULL,
    token_preview TEXT NOT NULL,
    expires_at TEXT
, scope TEXT NOT NULL DEFAULT 'inbox' CHECK (scope IN ('inbox', 'notes:read')));

-- table audit_logs
CREATE TABLE audit_logs (
    id TEXT PRIMARY KEY NOT NULL,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    action TEXT NOT NULL,
    old_data TEXT,
    new_data TEXT,
    changed_by TEXT,
    created_at TEXT NOT NULL
);

-- table auth_rate
CREATE TABLE auth_rate (
    bucket TEXT PRIMARY KEY NOT NULL,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL
);

-- table blog_categories
CREATE TABLE blog_categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT,
    sort_order INTEGER,
    created_at TEXT
);

-- table blog_post_tags
CREATE TABLE blog_post_tags (
    post_id TEXT NOT NULL,
    tag_id TEXT NOT NULL,
    PRIMARY KEY (post_id, tag_id)
);

-- table blog_posts
CREATE TABLE blog_posts (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    content TEXT NOT NULL,
    excerpt TEXT,
    featured_image TEXT,
    author_id TEXT NOT NULL,
    category_id TEXT,
    status TEXT,
    published_at TEXT,
    meta_title TEXT,
    meta_description TEXT,
    deleted_at TEXT,
    updated_by TEXT,
    created_at TEXT,
    updated_at TEXT
);

-- table blog_tags
CREATE TABLE blog_tags (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    created_at TEXT
);

-- table challenge_templates
CREATE TABLE challenge_templates (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    target_type TEXT NOT NULL,
    min_target INTEGER NOT NULL,
    max_target INTEGER NOT NULL,
    min_xp INTEGER NOT NULL,
    max_xp INTEGER NOT NULL,
    frequency TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    is_enabled INTEGER NOT NULL,
    created_at TEXT
);

-- table deleted_notes
CREATE TABLE deleted_notes (
    id TEXT PRIMARY KEY NOT NULL,
    note_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    title TEXT,
    deleted_at TEXT NOT NULL
);

-- table discounts
CREATE TABLE discounts (
    id TEXT PRIMARY KEY NOT NULL,
    creem_id TEXT,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    type TEXT NOT NULL,
    amount REAL,
    currency TEXT,
    percentage REAL,
    duration TEXT NOT NULL,
    duration_in_months INTEGER,
    expiry_date TEXT,
    max_redemptions INTEGER,
    redeem_count INTEGER,
    applies_to_products TEXT NOT NULL,
    status TEXT NOT NULL,
    mode TEXT NOT NULL,
    created_at TEXT,
    updated_at TEXT,
    created_by TEXT
);

-- table forum_categories
CREATE TABLE forum_categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT,
    icon TEXT,
    color TEXT,
    is_restricted INTEGER NOT NULL,
    thread_count INTEGER NOT NULL,
    sort_order INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- table forum_read_status
CREATE TABLE forum_read_status (
    user_id TEXT NOT NULL,
    thread_id TEXT NOT NULL,
    last_read_at TEXT NOT NULL,
    PRIMARY KEY (user_id, thread_id)
);

-- table forum_replies
CREATE TABLE forum_replies (
    id TEXT PRIMARY KEY NOT NULL,
    thread_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    attachments TEXT
);

-- table forum_threads
CREATE TABLE forum_threads (
    id TEXT PRIMARY KEY NOT NULL,
    category_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    is_pinned INTEGER NOT NULL,
    is_locked INTEGER NOT NULL,
    view_count INTEGER NOT NULL,
    reply_count INTEGER NOT NULL,
    last_reply_at TEXT,
    last_reply_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    attachments TEXT
);

-- table forum_xp_tracking
CREATE TABLE forum_xp_tracking (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    activity_type TEXT NOT NULL,
    activity_date TEXT NOT NULL,
    count INTEGER NOT NULL,
    created_at TEXT NOT NULL
);

-- table note_import_log
CREATE TABLE note_import_log (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    imported_at TEXT NOT NULL
);

-- table notes
CREATE TABLE notes (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT,
    pinned INTEGER,
    labels TEXT,
    archived INTEGER,
    timestamp INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    encrypted INTEGER,
    encryption_version TEXT
);

-- table notifications
CREATE TABLE notifications (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT,
    is_read INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    action_url TEXT,
    body TEXT,
    reference_type TEXT,
    reference_id TEXT
);

-- table onboarding_surveys
CREATE TABLE onboarding_surveys (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    user_role TEXT,
    user_role_other TEXT,
    usage_goal TEXT,
    experience_level TEXT,
    discovery_source TEXT,
    discovery_source_other TEXT,
    survey_version INTEGER,
    skipped INTEGER,
    created_at TEXT,
    usage_goal_other TEXT
);

-- table profiles
CREATE TABLE profiles (
    id TEXT PRIMARY KEY NOT NULL,
    display_name TEXT,
    phone_number TEXT,
    created_at TEXT,
    updated_at TEXT,
    encryption_salt TEXT,
    onboarding_completed INTEGER,
    onboarding_completed_at TEXT,
    avatar_url TEXT,
    forum_role TEXT NOT NULL,
    tour_completed INTEGER,
    role TEXT NOT NULL,
    is_banned INTEGER,
    blog_role TEXT
, email TEXT, password_hash TEXT, token_valid_after INTEGER NOT NULL DEFAULT 0, email_verified INTEGER NOT NULL DEFAULT 1, verification_sent_at TEXT);

-- table shared_note_access_log
CREATE TABLE shared_note_access_log (
    id TEXT PRIMARY KEY NOT NULL,
    token_hash TEXT NOT NULL,
    accessed_at TEXT NOT NULL
);

-- table shared_note_views
CREATE TABLE shared_note_views (
    id TEXT PRIMARY KEY NOT NULL,
    shared_note_id TEXT NOT NULL,
    viewed_at TEXT NOT NULL
);

-- table shared_notes
CREATE TABLE shared_notes (
    id TEXT PRIMARY KEY NOT NULL,
    note_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    token TEXT NOT NULL,
    encrypted_content TEXT NOT NULL,
    nonce TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT,
    view_count INTEGER NOT NULL,
    key_hex TEXT,
    visibility TEXT NOT NULL,
    team_id TEXT
);

-- table storage
CREATE TABLE storage (
        bucket TEXT,
        path TEXT,
        content BLOB,
        content_type TEXT,
        PRIMARY KEY (bucket, path)
      );

-- table subscription_webhook_logs
CREATE TABLE subscription_webhook_logs (
    id TEXT PRIMARY KEY NOT NULL,
    event_type TEXT NOT NULL,
    creem_subscription_id TEXT,
    payload TEXT NOT NULL,
    processed INTEGER,
    error_message TEXT,
    created_at TEXT
);

-- table subscriptions
CREATE TABLE subscriptions (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    creem_customer_id TEXT,
    creem_subscription_id TEXT,
    creem_product_id TEXT,
    plan_tier TEXT NOT NULL,
    status TEXT NOT NULL,
    current_period_start TEXT,
    current_period_end TEXT,
    cancel_at_period_end INTEGER,
    canceled_at TEXT,
    metadata TEXT,
    created_at TEXT,
    updated_at TEXT,
    mode TEXT NOT NULL,
    failed_payment_attempts INTEGER
);

-- table team_audit_logs
CREATE TABLE team_audit_logs (
    id TEXT PRIMARY KEY NOT NULL,
    team_id TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_user_id TEXT,
    details TEXT,
    created_at TEXT NOT NULL
);

-- table team_invites
CREATE TABLE team_invites (
    id TEXT PRIMARY KEY NOT NULL,
    team_id TEXT NOT NULL,
    inviter_id TEXT NOT NULL,
    invitee_email TEXT NOT NULL,
    invitee_id TEXT,
    role TEXT,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    responded_at TEXT,
    expires_at TEXT NOT NULL
);

-- table team_members
CREATE TABLE team_members (
    id TEXT PRIMARY KEY NOT NULL,
    team_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- table team_notes
CREATE TABLE team_notes (
    id TEXT PRIMARY KEY NOT NULL,
    team_id TEXT NOT NULL,
    note_id TEXT NOT NULL,
    shared_by TEXT NOT NULL,
    visibility TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- table teams
CREATE TABLE teams (
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    logo_url TEXT,
    accent_color TEXT,
    PRIMARY KEY (id, id)
);

-- table telegram_inbox
CREATE TABLE telegram_inbox (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    chat_id INTEGER NOT NULL,
    message_text TEXT NOT NULL,
    telegram_message_id INTEGER,
    processed INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    generated_title TEXT,
    generated_labels TEXT
);

-- table telegram_integrations
CREATE TABLE telegram_integrations (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    chat_id INTEGER,
    pairing_code TEXT,
    paired INTEGER NOT NULL,
    bot_token_hint TEXT,
    created_at TEXT NOT NULL
, photo_ocr_consent INTEGER NOT NULL DEFAULT 0);

-- table telegram_updates
CREATE TABLE telegram_updates (
    update_id INTEGER PRIMARY KEY,
    received_at TEXT NOT NULL
);

-- table user_achievements
CREATE TABLE user_achievements (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    achievement_id TEXT NOT NULL,
    unlocked_at TEXT
);

-- table user_keys
CREATE TABLE user_keys (
    user_id TEXT PRIMARY KEY NOT NULL,
    wrapped_dek_pass TEXT NOT NULL,
    pass_salt TEXT NOT NULL,
    kdf TEXT NOT NULL,
    kdf_iterations INTEGER NOT NULL,
    wrapped_dek_recovery TEXT NOT NULL,
    key_id TEXT NOT NULL,
    migrated_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
, inbox_public_key TEXT, inbox_private_key_enc TEXT, inbox_key_id TEXT, inbox_key_created_at TEXT);

-- table user_stats
CREATE TABLE user_stats (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    avatar_url TEXT,
    total_notes INTEGER,
    total_characters INTEGER,
    total_words INTEGER,
    streak_days INTEGER,
    longest_streak INTEGER,
    current_level INTEGER,
    total_xp INTEGER,
    last_active_at TEXT,
    updated_at TEXT
);

-- table user_usage
CREATE TABLE user_usage (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    metric_name TEXT NOT NULL,
    usage_count REAL NOT NULL,
    period_type TEXT NOT NULL,
    reset_at TEXT NOT NULL,
    created_at TEXT,
    updated_at TEXT
);

-- table weekly_challenges
CREATE TABLE weekly_challenges (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    target_type TEXT NOT NULL,
    target_value INTEGER NOT NULL,
    xp_reward INTEGER,
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    is_active INTEGER,
    created_at TEXT
);

