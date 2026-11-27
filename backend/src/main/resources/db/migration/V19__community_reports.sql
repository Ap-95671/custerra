CREATE TABLE community_moderator (
    account_id uuid PRIMARY KEY REFERENCES user_account(id) ON DELETE CASCADE
);

CREATE TABLE community_report (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    category text NOT NULL CHECK (category IN ('FLOOD','WILDFIRE','EARTHQUAKE','LANDSLIDE','SEVERE_WEATHER','VOLCANO','OTHER')),
    latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    observed_at timestamptz NOT NULL,
    description text NOT NULL CHECK (length(description) BETWEEN 10 AND 1200),
    status text NOT NULL CHECK (status IN ('PENDING','VERIFIED','REJECTED','WITHDRAWN')),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    public_latitude numeric(4,2) GENERATED ALWAYS AS (round(latitude::numeric,2)) STORED,
    public_longitude numeric(5,2) GENERATED ALWAYS AS (round(longitude::numeric,2)) STORED
);
CREATE INDEX community_report_owner_idx ON community_report(owner_id,created_at DESC,id);
CREATE INDEX community_report_moderation_idx ON community_report(status,updated_at,id);
CREATE INDEX community_report_public_idx ON community_report(observed_at DESC,id) WHERE status='VERIFIED';
CREATE INDEX community_report_similarity_idx ON community_report(category,public_latitude,public_longitude,observed_at)
    WHERE status IN ('PENDING','VERIFIED');

CREATE TABLE community_attachment (
    report_id uuid PRIMARY KEY REFERENCES community_report(id) ON DELETE CASCADE,
    png bytea NOT NULL CHECK (octet_length(png) BETWEEN 1 AND 1500000),
    expires_at timestamptz NOT NULL
);
CREATE INDEX community_attachment_expiry_idx ON community_attachment(expires_at);

CREATE TABLE community_abuse (
    report_id uuid NOT NULL REFERENCES community_report(id) ON DELETE CASCADE,
    reporter_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    revision integer NOT NULL,
    reason text NOT NULL CHECK (reason IN ('PERSONAL_INFORMATION','MISLEADING','SPAM','OTHER')),
    created_at timestamptz NOT NULL,
    resolved_at timestamptz,
    PRIMARY KEY (report_id,reporter_id,revision)
);
CREATE INDEX community_abuse_report_idx ON community_abuse(report_id) WHERE resolved_at IS NULL;
CREATE INDEX community_abuse_reporter_idx ON community_abuse(reporter_id,created_at DESC);

CREATE TABLE community_audit (
    id uuid PRIMARY KEY,
    report_id uuid NOT NULL REFERENCES community_report(id) ON DELETE CASCADE,
    actor_id uuid REFERENCES user_account(id) ON DELETE SET NULL,
    action text NOT NULL CHECK (action IN ('SUBMITTED','EDITED','VERIFIED','REJECTED','WITHDRAWN','FLAGGED')),
    revision integer NOT NULL,
    occurred_at timestamptz NOT NULL,
    reason varchar(400)
);
CREATE INDEX community_audit_report_idx ON community_audit(report_id,occurred_at DESC,id);
CREATE INDEX community_audit_actor_idx ON community_audit(actor_id,occurred_at DESC) WHERE actor_id IS NOT NULL;
CREATE INDEX community_audit_age_idx ON community_audit(occurred_at);
