CREATE TABLE family_notice_preference (
    contact_id uuid NOT NULL REFERENCES family_contact(id) ON DELETE CASCADE,
    recipient_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    receive boolean NOT NULL,
    push boolean NOT NULL CHECK (NOT push OR receive),
    enabled_at timestamptz NOT NULL,
    push_enabled_at timestamptz NOT NULL,
    PRIMARY KEY (contact_id,recipient_id)
);

CREATE TABLE family_notice_grant (
    id uuid PRIMARY KEY,
    contact_id uuid NOT NULL REFERENCES family_contact(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    recipient_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    journey_id uuid NOT NULL REFERENCES monitored_journey(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK(expires_at>created_at),
    UNIQUE(contact_id,owner_id,journey_id),
    CHECK(owner_id<>recipient_id)
);
CREATE INDEX family_notice_grant_journey ON family_notice_grant(journey_id, expires_at);

CREATE TABLE family_notice_item (
    id uuid PRIMARY KEY,
    grant_id uuid NOT NULL REFERENCES family_notice_grant(id) ON DELETE CASCADE,
    journey_notice_id uuid NOT NULL REFERENCES journey_notice(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL,
    acknowledged_at timestamptz,
    hazard varchar(40) NOT NULL,
    title varchar(500) NOT NULL,
    source varchar(100) NOT NULL,
    source_url varchar(2000),
    UNIQUE(grant_id,journey_notice_id)
);
CREATE INDEX family_notice_item_grant ON family_notice_item(grant_id, created_at DESC);

CREATE TABLE family_notice_delivery (
    id uuid PRIMARY KEY,
    item_id uuid NOT NULL REFERENCES family_notice_item(id) ON DELETE CASCADE,
    subscription_id uuid REFERENCES push_subscription(id) ON DELETE SET NULL,
    available_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
    updated_at timestamptz NOT NULL,
    status varchar(20) NOT NULL CHECK(status IN ('PENDING','SENDING','SENT','FAILED','CANCELLED','UNCERTAIN')),
    UNIQUE(item_id,subscription_id)
);
CREATE INDEX family_notice_pending ON family_notice_delivery(available_at,id) WHERE status='PENDING';
