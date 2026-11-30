BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL, 
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 3923b1b1466b

CREATE TABLE app_settings (
    key VARCHAR(128) NOT NULL, 
    value VARCHAR(1024) NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (key)
);

CREATE TABLE users (
    id VARCHAR(36) NOT NULL, 
    email VARCHAR(320), 
    phone VARCHAR(32), 
    display_name VARCHAR(255) NOT NULL, 
    status VARCHAR(32) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (email)
);

CREATE TABLE families (
    id VARCHAR(36) NOT NULL, 
    name VARCHAR(255) NOT NULL, 
    created_by_user_id VARCHAR(36) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(created_by_user_id) REFERENCES users (id)
);

CREATE TABLE login_tokens (
    id VARCHAR(36) NOT NULL, 
    user_id VARCHAR(36) NOT NULL, 
    token_hash VARCHAR(128) NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    used_at TIMESTAMP WITH TIME ZONE, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE UNIQUE INDEX ix_login_tokens_token_hash ON login_tokens (token_hash);

CREATE TABLE activity_logs (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    actor_id VARCHAR(36), 
    action VARCHAR(64) NOT NULL, 
    object_type VARCHAR(64) NOT NULL, 
    object_id VARCHAR(36), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    metadata JSON, 
    PRIMARY KEY (id), 
    FOREIGN KEY(actor_id) REFERENCES users (id), 
    FOREIGN KEY(family_id) REFERENCES families (id)
);

CREATE TABLE care_profiles (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    display_name VARCHAR(255) NOT NULL, 
    greeting_name VARCHAR(255) NOT NULL, 
    preferred_language VARCHAR(8) NOT NULL, 
    timezone VARCHAR(64) NOT NULL, 
    linked_user_id VARCHAR(36), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(linked_user_id) REFERENCES users (id)
);

CREATE TABLE notifications (
    id VARCHAR(36) NOT NULL, 
    recipient_user_id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36), 
    type VARCHAR(64) NOT NULL, 
    payload JSON, 
    status VARCHAR(16) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    read_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(recipient_user_id) REFERENCES users (id)
);

CREATE TABLE roles (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    name VARCHAR(64) NOT NULL, 
    is_system BOOLEAN NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id)
);

CREATE TABLE family_members (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    user_id VARCHAR(36) NOT NULL, 
    role_id VARCHAR(36) NOT NULL, 
    status VARCHAR(32) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(role_id) REFERENCES roles (id), 
    FOREIGN KEY(user_id) REFERENCES users (id), 
    CONSTRAINT uq_family_members_family_id_user_id UNIQUE (family_id, user_id)
);

CREATE TABLE medicines (
    id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    display_name VARCHAR(255) NOT NULL, 
    instructions_text TEXT, 
    quantity_remaining INTEGER, 
    refill_date DATE, 
    responsible_user_id VARCHAR(36), 
    active BOOLEAN NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(responsible_user_id) REFERENCES users (id)
);

CREATE TABLE role_permissions (
    id VARCHAR(36) NOT NULL, 
    role_id VARCHAR(36) NOT NULL, 
    permission VARCHAR(100) NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(role_id) REFERENCES roles (id), 
    CONSTRAINT uq_role_permissions_role_id_permission UNIQUE (role_id, permission)
);

CREATE TABLE tasks (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36), 
    title VARCHAR(255) NOT NULL, 
    description TEXT, 
    assigned_to_user_id VARCHAR(36), 
    due_at TIMESTAMP WITH TIME ZONE, 
    status VARCHAR(16) NOT NULL, 
    priority VARCHAR(16) NOT NULL, 
    created_by_user_id VARCHAR(36) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(assigned_to_user_id) REFERENCES users (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(created_by_user_id) REFERENCES users (id), 
    FOREIGN KEY(family_id) REFERENCES families (id)
);

INSERT INTO alembic_version (version_num) VALUES ('3923b1b1466b') RETURNING alembic_version.version_num;

-- Running upgrade 3923b1b1466b -> a1b2c3d4e5f6

ALTER TABLE users ADD COLUMN role VARCHAR(32);

ALTER TABLE users ADD COLUMN other_role VARCHAR(120);

UPDATE alembic_version SET version_num='a1b2c3d4e5f6' WHERE alembic_version.version_num = '3923b1b1466b';

-- Running upgrade a1b2c3d4e5f6 -> b2c3d4e5f6a7

CREATE TABLE parent_onboarding_profiles (
    id VARCHAR(36) NOT NULL, 
    user_id VARCHAR(36) NOT NULL, 
    parent_full_name VARCHAR(120), 
    preferred_name VARCHAR(60), 
    relationship VARCHAR(20), 
    date_of_birth DATE, 
    approximate_age INTEGER, 
    profile_picture_url VARCHAR(500), 
    preferred_language VARCHAR(20), 
    parent_mobile VARCHAR(20), 
    known_health_conditions TEXT, 
    allergies TEXT, 
    primary_doctor_name VARCHAR(120), 
    doctor_contact_number VARCHAR(30), 
    preferred_hospital VARCHAR(160), 
    care_instructions TEXT, 
    caregiver_name VARCHAR(120), 
    caregiver_relationship VARCHAR(60), 
    caregiver_phone VARCHAR(30), 
    caregiver_email VARCHAR(254), 
    updated_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    UNIQUE (user_id), 
    FOREIGN KEY(user_id) REFERENCES users (id)
);

UPDATE alembic_version SET version_num='b2c3d4e5f6a7' WHERE alembic_version.version_num = 'a1b2c3d4e5f6';

-- Running upgrade b2c3d4e5f6a7 -> c3d4e5f6a7b8

CREATE TABLE parent_invites (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    membership_id VARCHAR(36) NOT NULL, 
    user_id VARCHAR(36) NOT NULL, 
    email VARCHAR(320) NOT NULL, 
    token_hash VARCHAR(128) NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    used_at TIMESTAMP WITH TIME ZONE, 
    created_by_user_id VARCHAR(36) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(membership_id) REFERENCES family_members (id), 
    FOREIGN KEY(user_id) REFERENCES users (id), 
    FOREIGN KEY(created_by_user_id) REFERENCES users (id)
);

CREATE UNIQUE INDEX ix_parent_invites_token_hash ON parent_invites (token_hash);

UPDATE alembic_version SET version_num='c3d4e5f6a7b8' WHERE alembic_version.version_num = 'b2c3d4e5f6a7';

-- Running upgrade c3d4e5f6a7b8 -> d4e5f6a7b8c9

CREATE TABLE auth_sessions (
    id VARCHAR(36) NOT NULL, 
    user_id VARCHAR(36) NOT NULL, 
    token_hash VARCHAR(128) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    revoked_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE UNIQUE INDEX ix_auth_sessions_token_hash ON auth_sessions (token_hash);

UPDATE alembic_version SET version_num='d4e5f6a7b8c9' WHERE alembic_version.version_num = 'c3d4e5f6a7b8';

-- Running upgrade d4e5f6a7b8c9 -> e5f6a7b8c9d0

CREATE TABLE prescription_scans (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    uploaded_by_user_id VARCHAR(36) NOT NULL, 
    document_type VARCHAR(32) NOT NULL, 
    status VARCHAR(32) NOT NULL, 
    proposed JSON, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(uploaded_by_user_id) REFERENCES users (id)
);

CREATE TABLE medicine_reminders (
    id VARCHAR(36) NOT NULL, 
    medicine_id VARCHAR(36) NOT NULL, 
    time_of_day VARCHAR(5) NOT NULL, 
    active BOOLEAN NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(medicine_id) REFERENCES medicines (id)
);

UPDATE alembic_version SET version_num='e5f6a7b8c9d0' WHERE alembic_version.version_num = 'd4e5f6a7b8c9';

-- Running upgrade e5f6a7b8c9d0 -> b7c8d9e0f1a2

CREATE TABLE appointments (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    scheduled_date DATE NOT NULL, 
    start_time VARCHAR(8) NOT NULL, 
    provider VARCHAR(255) NOT NULL, 
    reason VARCHAR(255) NOT NULL, 
    notes TEXT NOT NULL, 
    status VARCHAR(16) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id)
);

UPDATE alembic_version SET version_num='b7c8d9e0f1a2' WHERE alembic_version.version_num = 'e5f6a7b8c9d0';

-- Running upgrade b7c8d9e0f1a2 -> f1a2b3c4d5e6

ALTER TABLE medicines ADD COLUMN image_data BYTEA;

ALTER TABLE medicines ADD COLUMN image_content_type VARCHAR(100);

UPDATE alembic_version SET version_num='f1a2b3c4d5e6' WHERE alembic_version.version_num = 'b7c8d9e0f1a2';

-- Running upgrade f1a2b3c4d5e6 -> a9c4e2b7d1f0

ALTER TABLE prescription_scans ADD COLUMN image_data BYTEA;

ALTER TABLE prescription_scans ADD COLUMN image_content_type VARCHAR(100);

ALTER TABLE medicines ADD COLUMN prescription_scan_id VARCHAR(36);

ALTER TABLE medicines ADD CONSTRAINT fk_medicines_prescription_scan_id FOREIGN KEY(prescription_scan_id) REFERENCES prescription_scans (id);

ALTER TABLE medicines ADD COLUMN unit_price NUMERIC(10, 2);

ALTER TABLE medicines ADD COLUMN total_medicine_count INTEGER;

ALTER TABLE medicines ADD COLUMN total_price NUMERIC(10, 2);

UPDATE alembic_version SET version_num='a9c4e2b7d1f0' WHERE alembic_version.version_num = 'f1a2b3c4d5e6';

-- Running upgrade a9c4e2b7d1f0 -> c1d2e3f4a5b6

CREATE TABLE medicine_doses (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    medicine_id VARCHAR(36) NOT NULL, 
    dose_date DATE NOT NULL, 
    slot VARCHAR(8) NOT NULL, 
    status VARCHAR(16) NOT NULL, 
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    recorded_by_user_id VARCHAR(36), 
    source VARCHAR(16) NOT NULL, 
    remind_at TIMESTAMP WITH TIME ZONE, 
    family_alerted_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_medicine_dose_slot UNIQUE (medicine_id, dose_date, slot), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(medicine_id) REFERENCES medicines (id), 
    FOREIGN KEY(recorded_by_user_id) REFERENCES users (id)
);

UPDATE alembic_version SET version_num='c1d2e3f4a5b6' WHERE alembic_version.version_num = 'a9c4e2b7d1f0';

-- Running upgrade c1d2e3f4a5b6 -> d2e3f4a5b6c7

CREATE TABLE health_checkins (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    parent_user_id VARCHAR(36) NOT NULL, 
    checkin_date DATE NOT NULL, 
    step VARCHAR(16) NOT NULL, 
    health_text TEXT, 
    urgent BOOLEAN NOT NULL, 
    started_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    summary_sent_at TIMESTAMP WITH TIME ZONE, 
    pending_medicine_id VARCHAR(36), 
    PRIMARY KEY (id), 
    CONSTRAINT uq_health_checkin_profile_date UNIQUE (care_profile_id, checkin_date), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(parent_user_id) REFERENCES users (id)
);

CREATE TABLE chat_messages (
    id VARCHAR(36) NOT NULL, 
    checkin_id VARCHAR(36) NOT NULL, 
    sender VARCHAR(8) NOT NULL, 
    text TEXT NOT NULL, 
    language VARCHAR(8) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(checkin_id) REFERENCES health_checkins (id)
);

UPDATE alembic_version SET version_num='d2e3f4a5b6c7' WHERE alembic_version.version_num = 'c1d2e3f4a5b6';

-- Running upgrade d2e3f4a5b6c7 -> f7a8b9c0d1e2

ALTER TABLE chat_messages ADD COLUMN seq INTEGER DEFAULT '0' NOT NULL;

UPDATE chat_messages SET seq = ( SELECT COUNT(*) FROM chat_messages AS earlier WHERE earlier.checkin_id = chat_messages.checkin_id AND (earlier.created_at < chat_messages.created_at OR (earlier.created_at = chat_messages.created_at AND earlier.id <= chat_messages.id)));

CREATE INDEX ix_chat_messages_checkin_id ON chat_messages (checkin_id);

CREATE INDEX ix_medicine_doses_profile_date ON medicine_doses (care_profile_id, dose_date);

UPDATE alembic_version SET version_num='f7a8b9c0d1e2' WHERE alembic_version.version_num = 'd2e3f4a5b6c7';

-- Running upgrade f7a8b9c0d1e2 -> e8f9a0b1c2d3

UPDATE users SET role = 'manager' WHERE role = 'child_of_parent';

UPDATE alembic_version SET version_num='e8f9a0b1c2d3' WHERE alembic_version.version_num = 'f7a8b9c0d1e2';

-- Running upgrade e8f9a0b1c2d3 -> 0a1b2c3d4e5f

ALTER TABLE family_members ADD COLUMN relationship VARCHAR(20);

ALTER TABLE care_profiles ADD COLUMN linked_member_id VARCHAR(36);

ALTER TABLE care_profiles ADD CONSTRAINT fk_care_profiles_linked_member_id_family_members FOREIGN KEY(linked_member_id) REFERENCES family_members (id);

UPDATE alembic_version SET version_num='0a1b2c3d4e5f' WHERE alembic_version.version_num = 'e8f9a0b1c2d3';

-- Running upgrade 0a1b2c3d4e5f -> 1b2c3d4e5f60

ALTER TABLE medicines ADD COLUMN purpose VARCHAR(120);

ALTER TABLE appointments ADD COLUMN location VARCHAR(255);

UPDATE alembic_version SET version_num='1b2c3d4e5f60' WHERE alembic_version.version_num = '0a1b2c3d4e5f';

-- Running upgrade 1b2c3d4e5f60 -> 2c3d4e5f6a71

ALTER TABLE parent_onboarding_profiles ADD COLUMN gender VARCHAR(16);

UPDATE alembic_version SET version_num='2c3d4e5f6a71' WHERE alembic_version.version_num = '1b2c3d4e5f60';

-- Running upgrade 2c3d4e5f6a71 -> 3d4e5f6a7b82

ALTER TABLE parent_onboarding_profiles ADD COLUMN care_profile_id VARCHAR(36);

ALTER TABLE parent_onboarding_profiles ADD CONSTRAINT fk_parent_onboarding_profiles_care_profile_id FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id);

ALTER TABLE parent_onboarding_profiles ALTER COLUMN user_id DROP NOT NULL;

UPDATE alembic_version SET version_num='3d4e5f6a7b82' WHERE alembic_version.version_num = '2c3d4e5f6a71';

-- Running upgrade 3d4e5f6a7b82 -> 4e5f6a7b8c94

ALTER TABLE parent_onboarding_profiles ADD COLUMN calcium_deficiency BOOLEAN;

ALTER TABLE parent_onboarding_profiles ADD COLUMN calcium_deficiency_notes TEXT;

ALTER TABLE parent_onboarding_profiles ADD COLUMN sugar_problems BOOLEAN;

ALTER TABLE parent_onboarding_profiles ADD COLUMN sugar_problems_notes TEXT;

UPDATE alembic_version SET version_num='4e5f6a7b8c94' WHERE alembic_version.version_num = '3d4e5f6a7b82';

-- Running upgrade 4e5f6a7b8c94 -> 5f6a7b8c9d05

ALTER TABLE parent_onboarding_profiles ADD COLUMN deficiencies TEXT;

UPDATE alembic_version SET version_num='5f6a7b8c9d05' WHERE alembic_version.version_num = '4e5f6a7b8c94';

-- Running upgrade 5f6a7b8c9d05 -> 6a7b8c9d0e16

ALTER TABLE parent_onboarding_profiles ADD COLUMN notes TEXT;

UPDATE alembic_version SET version_num='6a7b8c9d0e16' WHERE alembic_version.version_num = '5f6a7b8c9d05';

-- Running upgrade 6a7b8c9d0e16 -> 7b8c9d0e1f28

CREATE TABLE meal_logs (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    checkin_id VARCHAR(36), 
    log_date DATE NOT NULL, 
    meals VARCHAR(32) NOT NULL, 
    text TEXT NOT NULL, 
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    recorded_by_user_id VARCHAR(36), 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(checkin_id) REFERENCES health_checkins (id), 
    FOREIGN KEY(recorded_by_user_id) REFERENCES users (id)
);

CREATE INDEX ix_meal_logs_profile_date ON meal_logs (care_profile_id, log_date);

UPDATE alembic_version SET version_num='7b8c9d0e1f28' WHERE alembic_version.version_num = '6a7b8c9d0e16';

-- Running upgrade 7b8c9d0e1f28 -> 8c9d0e1f2a39

ALTER TABLE health_checkins ADD COLUMN session_seq INTEGER;

UPDATE alembic_version SET version_num='8c9d0e1f2a39' WHERE alembic_version.version_num = '7b8c9d0e1f28';

-- Running upgrade 8c9d0e1f2a39 -> 9d0e1f2a3b4a

CREATE TABLE conversation_summaries (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    checkin_id VARCHAR(36) NOT NULL, 
    from_seq INTEGER NOT NULL, 
    to_seq INTEGER NOT NULL, 
    summary TEXT NOT NULL, 
    important JSON, 
    source VARCHAR(16) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_conversation_summary_part UNIQUE (checkin_id, from_seq), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(checkin_id) REFERENCES health_checkins (id)
);

CREATE INDEX ix_conversation_summaries_checkin_id ON conversation_summaries (checkin_id);

UPDATE alembic_version SET version_num='9d0e1f2a3b4a' WHERE alembic_version.version_num = '8c9d0e1f2a39';

-- Running upgrade 9d0e1f2a3b4a -> af1e2d3c4b5a

ALTER TABLE parent_onboarding_profiles ADD COLUMN profile_photo_data BYTEA;

ALTER TABLE parent_onboarding_profiles ADD COLUMN profile_photo_content_type VARCHAR(100);

UPDATE alembic_version SET version_num='af1e2d3c4b5a' WHERE alembic_version.version_num = '9d0e1f2a3b4a';

-- Running upgrade af1e2d3c4b5a -> c7e1a9d4f2b3

ALTER TABLE medicines ADD COLUMN prescription_image_data BYTEA;

ALTER TABLE medicines ADD COLUMN prescription_image_content_type VARCHAR(100);

UPDATE alembic_version SET version_num='c7e1a9d4f2b3' WHERE alembic_version.version_num = 'af1e2d3c4b5a';

-- Running upgrade c7e1a9d4f2b3 -> d8f2b0e5a3c4

CREATE TABLE emergencies (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    checkin_id VARCHAR(36), 
    reported_by_user_id VARCHAR(36), 
    text TEXT NOT NULL, 
    source VARCHAR(16) NOT NULL, 
    status VARCHAR(16) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    completed_at TIMESTAMP WITH TIME ZONE, 
    completed_by_user_id VARCHAR(36), 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(checkin_id) REFERENCES health_checkins (id) ON DELETE CASCADE, 
    FOREIGN KEY(reported_by_user_id) REFERENCES users (id), 
    FOREIGN KEY(completed_by_user_id) REFERENCES users (id)
);

CREATE INDEX IF NOT EXISTS ix_emergencies_family_status ON emergencies (family_id, status);

UPDATE alembic_version SET version_num='d8f2b0e5a3c4' WHERE alembic_version.version_num = 'c7e1a9d4f2b3';

-- Running upgrade d8f2b0e5a3c4 -> a9b8c7d6e5f4

ALTER TABLE medicines ADD COLUMN take_until DATE;

UPDATE alembic_version SET version_num='a9b8c7d6e5f4' WHERE alembic_version.version_num = 'd8f2b0e5a3c4';

-- Running upgrade a9b8c7d6e5f4 -> b1c2d3e4f5a6

CREATE TABLE task_share_links (
    id VARCHAR(36) NOT NULL, 
    task_id VARCHAR(36) NOT NULL, 
    created_by_user_id VARCHAR(36) NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    revoked_at TIMESTAMP WITH TIME ZONE, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(task_id) REFERENCES tasks (id) ON DELETE CASCADE, 
    FOREIGN KEY(created_by_user_id) REFERENCES users (id)
);

CREATE INDEX ix_task_share_links_task_id ON task_share_links (task_id);

CREATE TABLE task_notes (
    id VARCHAR(36) NOT NULL, 
    task_id VARCHAR(36) NOT NULL, 
    body TEXT NOT NULL, 
    author_name VARCHAR(100), 
    share_link_id VARCHAR(36), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(task_id) REFERENCES tasks (id) ON DELETE CASCADE, 
    FOREIGN KEY(share_link_id) REFERENCES task_share_links (id) ON DELETE SET NULL
);

CREATE INDEX ix_task_notes_task_id ON task_notes (task_id);

CREATE TABLE task_images (
    id VARCHAR(36) NOT NULL, 
    task_id VARCHAR(36) NOT NULL, 
    content_type VARCHAR(100) NOT NULL, 
    size_bytes INTEGER NOT NULL, 
    data BYTEA NOT NULL, 
    share_link_id VARCHAR(36), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(task_id) REFERENCES tasks (id) ON DELETE CASCADE, 
    FOREIGN KEY(share_link_id) REFERENCES task_share_links (id) ON DELETE SET NULL
);

CREATE INDEX ix_task_images_task_id ON task_images (task_id);

UPDATE alembic_version SET version_num='b1c2d3e4f5a6' WHERE alembic_version.version_num = 'a9b8c7d6e5f4';

-- Running upgrade b1c2d3e4f5a6 -> e4c1b7a9d2f3

ALTER TABLE appointments ADD COLUMN fee NUMERIC(10, 2);

ALTER TABLE appointments ADD COLUMN doctor_notes TEXT;

ALTER TABLE medicines ADD COLUMN appointment_id VARCHAR(36);

ALTER TABLE medicines ADD CONSTRAINT fk_medicines_appointment_id FOREIGN KEY(appointment_id) REFERENCES appointments (id) ON DELETE SET NULL;

CREATE INDEX ix_medicines_appointment_id ON medicines (appointment_id);

UPDATE alembic_version SET version_num='e4c1b7a9d2f3' WHERE alembic_version.version_num = 'b1c2d3e4f5a6';

-- Running upgrade e4c1b7a9d2f3 -> f5d2c8b1a4e6

ALTER TABLE appointments ADD COLUMN responsible_user_id VARCHAR(36);

ALTER TABLE appointments ADD CONSTRAINT fk_appointments_responsible_user_id FOREIGN KEY(responsible_user_id) REFERENCES users (id) ON DELETE SET NULL;

UPDATE alembic_version SET version_num='f5d2c8b1a4e6' WHERE alembic_version.version_num = 'e4c1b7a9d2f3';

-- Running upgrade f5d2c8b1a4e6 -> a7e3f9c2b6d1

CREATE TABLE family_chat_conversations (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    user_id VARCHAR(36) NOT NULL, 
    title VARCHAR(120) NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_family_chat_conversations_user_id ON family_chat_conversations (user_id);

CREATE TABLE family_chat_messages (
    id VARCHAR(36) NOT NULL, 
    conversation_id VARCHAR(36) NOT NULL, 
    seq INTEGER NOT NULL, 
    role VARCHAR(16) NOT NULL, 
    text TEXT NOT NULL, 
    destination VARCHAR(60), 
    source VARCHAR(16), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(conversation_id) REFERENCES family_chat_conversations (id) ON DELETE CASCADE
);

CREATE INDEX ix_family_chat_messages_conversation_id ON family_chat_messages (conversation_id);

UPDATE alembic_version SET version_num='a7e3f9c2b6d1' WHERE alembic_version.version_num = 'f5d2c8b1a4e6';

-- Running upgrade a7e3f9c2b6d1 -> b8d4e1f6a3c9

CREATE TABLE insurance_policies (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36), 
    policy_type VARCHAR(32) NOT NULL, 
    insurer VARCHAR(120) NOT NULL, 
    plan_name VARCHAR(160), 
    policy_number VARCHAR(80), 
    sum_insured NUMERIC(14, 2), 
    premium NUMERIC(12, 2), 
    premium_frequency VARCHAR(16) NOT NULL, 
    start_date DATE, 
    renewal_date DATE NOT NULL, 
    last_renewed_on DATE, 
    agent_name VARCHAR(120), 
    agent_phone VARCHAR(32), 
    helpline VARCHAR(32), 
    notes TEXT, 
    responsible_user_id VARCHAR(36), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE SET NULL, 
    FOREIGN KEY(responsible_user_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX ix_insurance_policies_family_id ON insurance_policies (family_id);

UPDATE alembic_version SET version_num='b8d4e1f6a3c9' WHERE alembic_version.version_num = 'a7e3f9c2b6d1';

-- Running upgrade b8d4e1f6a3c9 -> c9f5a2d7b4e8

ALTER TABLE insurance_policies ADD COLUMN document_data BYTEA;

ALTER TABLE insurance_policies ADD COLUMN document_content_type VARCHAR(100);

ALTER TABLE insurance_policies ADD COLUMN document_name VARCHAR(200);

UPDATE alembic_version SET version_num='c9f5a2d7b4e8' WHERE alembic_version.version_num = 'b8d4e1f6a3c9';

-- Running upgrade c9f5a2d7b4e8 -> d3a6b9e2c5f1

ALTER TABLE family_chat_messages ADD COLUMN card JSON;

UPDATE alembic_version SET version_num='d3a6b9e2c5f1' WHERE alembic_version.version_num = 'c9f5a2d7b4e8';

-- Running upgrade d3a6b9e2c5f1 -> a7c3e9f1b5d2

CREATE TABLE parent_notes (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    created_by_user_id VARCHAR(36) NOT NULL, 
    text TEXT NOT NULL, 
    remind_at TIMESTAMP WITH TIME ZONE, 
    remind_user_id VARCHAR(36), 
    send_reminder BOOLEAN NOT NULL, 
    task_id VARCHAR(36), 
    reminded_at TIMESTAMP WITH TIME ZONE, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(created_by_user_id) REFERENCES users (id), 
    FOREIGN KEY(remind_user_id) REFERENCES users (id), 
    FOREIGN KEY(task_id) REFERENCES tasks (id)
);

CREATE INDEX ix_parent_notes_care_profile_id ON parent_notes (care_profile_id);

CREATE INDEX ix_parent_notes_due ON parent_notes (reminded_at, remind_at);

UPDATE alembic_version SET version_num='a7c3e9f1b5d2' WHERE alembic_version.version_num = 'd3a6b9e2c5f1';

-- Running upgrade a7c3e9f1b5d2 -> b8d4f0a2c6e3

CREATE TABLE health_notes (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    kind VARCHAR(16) NOT NULL, 
    label VARCHAR(120) NOT NULL, 
    value VARCHAR(60), 
    value_num FLOAT, 
    value_num2 FLOAT, 
    source VARCHAR(16) NOT NULL, 
    source_text TEXT, 
    active BOOLEAN NOT NULL, 
    recorded_by_user_id VARCHAR(36), 
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(recorded_by_user_id) REFERENCES users (id)
);

CREATE INDEX ix_health_notes_profile_kind ON health_notes (care_profile_id, kind, recorded_at);

UPDATE alembic_version SET version_num='b8d4f0a2c6e3' WHERE alembic_version.version_num = 'a7c3e9f1b5d2';

-- Running upgrade b8d4f0a2c6e3 -> c9e5a1b3d7f4

CREATE TABLE daily_fine (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    day DATE NOT NULL, 
    fine_at TIMESTAMP WITH TIME ZONE, 
    asked_at TIMESTAMP WITH TIME ZONE, 
    family_told_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_daily_fine_profile_day UNIQUE (care_profile_id, day), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id)
);

CREATE TABLE care_alerts_sent (
    id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    kind VARCHAR(40) NOT NULL, 
    period VARCHAR(20) NOT NULL, 
    sent_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_care_alert_once UNIQUE (care_profile_id, kind, period), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id)
);

CREATE TABLE refill_requests (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    medicine_id VARCHAR(36) NOT NULL, 
    tablets_left INTEGER, 
    asked_user_id VARCHAR(36), 
    task_id VARCHAR(36), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id), 
    FOREIGN KEY(medicine_id) REFERENCES medicines (id), 
    FOREIGN KEY(asked_user_id) REFERENCES users (id), 
    FOREIGN KEY(task_id) REFERENCES tasks (id)
);

CREATE INDEX ix_refill_requests_medicine_id ON refill_requests (medicine_id);

CREATE TABLE help_requests (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    kind VARCHAR(20) NOT NULL, 
    note TEXT, 
    status VARCHAR(12) NOT NULL, 
    asked_by_user_id VARCHAR(36), 
    decided_by_user_id VARCHAR(36), 
    task_id VARCHAR(36), 
    amount NUMERIC(12, 2), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    decided_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(asked_by_user_id) REFERENCES users (id), 
    FOREIGN KEY(decided_by_user_id) REFERENCES users (id), 
    FOREIGN KEY(task_id) REFERENCES tasks (id)
);

CREATE INDEX ix_help_requests_care_profile_id ON help_requests (care_profile_id);

CREATE TABLE family_posts (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    author_user_id VARCHAR(36) NOT NULL, 
    kind VARCHAR(8) NOT NULL, 
    text TEXT, 
    data BYTEA, 
    content_type VARCHAR(100), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    seen_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(author_user_id) REFERENCES users (id)
);

CREATE INDEX ix_family_posts_care_profile_id ON family_posts (care_profile_id);

CREATE TABLE care_contacts (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    name VARCHAR(120) NOT NULL, 
    role VARCHAR(20) NOT NULL, 
    phone VARCHAR(30), 
    address VARCHAR(240), 
    birthday_month INTEGER, 
    birthday_day INTEGER, 
    sort_order INTEGER NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE
);

CREATE INDEX ix_care_contacts_care_profile_id ON care_contacts (care_profile_id);

CREATE TABLE care_cards (
    id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    blood_group VARCHAR(8), 
    emergency_name VARCHAR(120), 
    emergency_phone VARCHAR(30), 
    notes TEXT, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (care_profile_id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE
);

CREATE TABLE parent_privacy (
    id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    share_words BOOLEAN NOT NULL, 
    share_chats BOOLEAN NOT NULL, 
    video_auto_answer BOOLEAN NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (care_profile_id), 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE
);

CREATE TABLE medical_documents (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    kind VARCHAR(20) NOT NULL, 
    title VARCHAR(160) NOT NULL, 
    doc_date DATE, 
    text TEXT, 
    data BYTEA, 
    content_type VARCHAR(100), 
    file_name VARCHAR(200), 
    uploaded_by_user_id VARCHAR(36), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(uploaded_by_user_id) REFERENCES users (id)
);

CREATE INDEX ix_medical_documents_care_profile_id ON medical_documents (care_profile_id);

CREATE TABLE medical_share_links (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    created_by_user_id VARCHAR(36) NOT NULL, 
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    revoked_at TIMESTAMP WITH TIME ZONE, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(created_by_user_id) REFERENCES users (id)
);

CREATE INDEX ix_medical_share_links_care_profile_id ON medical_share_links (care_profile_id);

CREATE TABLE care_expenses (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    paid_by_user_id VARCHAR(36) NOT NULL, 
    amount NUMERIC(12, 2) NOT NULL, 
    what VARCHAR(160) NOT NULL, 
    spent_on DATE NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(paid_by_user_id) REFERENCES users (id)
);

CREATE INDEX ix_care_expenses_care_profile_id ON care_expenses (care_profile_id);

CREATE TABLE care_visits (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    user_id VARCHAR(36) NOT NULL, 
    visit_date DATE NOT NULL, 
    appointment_id VARCHAR(36), 
    note VARCHAR(240), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(user_id) REFERENCES users (id), 
    FOREIGN KEY(appointment_id) REFERENCES appointments (id)
);

CREATE INDEX ix_care_visits_care_profile_id ON care_visits (care_profile_id);

CREATE TABLE video_calls (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    caller_user_id VARCHAR(36) NOT NULL, 
    status VARCHAR(12) NOT NULL, 
    offer TEXT, 
    answer TEXT, 
    caller_ice JSON NOT NULL, 
    callee_ice JSON NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    answered_at TIMESTAMP WITH TIME ZONE, 
    ended_at TIMESTAMP WITH TIME ZONE, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(caller_user_id) REFERENCES users (id)
);

CREATE INDEX ix_video_calls_care_profile_id ON video_calls (care_profile_id);

CREATE TABLE paperwork_items (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    kind VARCHAR(24) NOT NULL, 
    title VARCHAR(160) NOT NULL, 
    due_date DATE NOT NULL, 
    note TEXT, 
    done_on DATE, 
    created_by_user_id VARCHAR(36), 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(created_by_user_id) REFERENCES users (id)
);

CREATE INDEX ix_paperwork_items_care_profile_id ON paperwork_items (care_profile_id);

CREATE TABLE carer_reports (
    id VARCHAR(36) NOT NULL, 
    family_id VARCHAR(36) NOT NULL, 
    care_profile_id VARCHAR(36) NOT NULL, 
    user_id VARCHAR(36) NOT NULL, 
    kind VARCHAR(12) NOT NULL, 
    text TEXT NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(family_id) REFERENCES families (id) ON DELETE CASCADE, 
    FOREIGN KEY(care_profile_id) REFERENCES care_profiles (id) ON DELETE CASCADE, 
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE INDEX ix_carer_reports_care_profile_id ON carer_reports (care_profile_id);

UPDATE alembic_version SET version_num='c9e5a1b3d7f4' WHERE alembic_version.version_num = 'b8d4f0a2c6e3';

-- Running upgrade c9e5a1b3d7f4 -> 6b5b7a62f20f

ALTER TABLE chat_messages ADD COLUMN image_data BYTEA;

ALTER TABLE chat_messages ADD COLUMN image_content_type VARCHAR(100);

UPDATE alembic_version SET version_num='6b5b7a62f20f' WHERE alembic_version.version_num = 'c9e5a1b3d7f4';

-- Running upgrade 6b5b7a62f20f -> a7c3e9d2f1b4

ALTER TABLE tasks ADD COLUMN cost NUMERIC(10, 2);

UPDATE alembic_version SET version_num='a7c3e9d2f1b4' WHERE alembic_version.version_num = '6b5b7a62f20f';

COMMIT;

