CREATE TABLE family_contact (
    id uuid PRIMARY KEY,
    inviter_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    invitee_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('PENDING','ACCEPTED','REJECTED','REVOKED','EXPIRED')),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    CHECK (inviter_id <> invitee_id AND expires_at > created_at)
);
CREATE UNIQUE INDEX family_contact_live_pair ON family_contact
    (least(inviter_id,invitee_id), greatest(inviter_id,invitee_id))
    WHERE status IN ('PENDING','ACCEPTED');
CREATE INDEX family_contact_inviter_idx ON family_contact(inviter_id, created_at DESC);
CREATE INDEX family_contact_invitee_idx ON family_contact(invitee_id, created_at DESC);

CREATE TABLE family_share (
    id uuid PRIMARY KEY,
    contact_id uuid NOT NULL REFERENCES family_contact(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('LOCATION','JOURNEY','CHECK_IN','ALERT')),
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    acknowledged_at timestamptz,
    journey_id uuid REFERENCES monitored_journey(id) ON DELETE CASCADE,
    notification_id uuid REFERENCES notification_item(id) ON DELETE CASCADE,
    latitude double precision CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision CHECK (longitude BETWEEN -180 AND 180),
    check_in text CHECK (check_in IN ('OK','PLEASE_CONTACT_ME')),
    CHECK (expires_at > created_at),
    CHECK ((kind = 'LOCATION') = (latitude IS NOT NULL) AND (kind = 'LOCATION') = (longitude IS NOT NULL)),
    CHECK ((kind = 'JOURNEY') = (journey_id IS NOT NULL)),
    CHECK ((kind = 'ALERT') = (notification_id IS NOT NULL)),
    CHECK ((kind = 'CHECK_IN') = (check_in IS NOT NULL)),
    CHECK (acknowledged_at IS NULL OR kind = 'CHECK_IN')
);
CREATE INDEX family_share_contact_idx ON family_share(contact_id,expires_at);
CREATE INDEX family_share_owner_idx ON family_share(owner_id,expires_at);
CREATE INDEX family_share_expiry_idx ON family_share(expires_at);
CREATE INDEX family_share_journey_idx ON family_share(journey_id) WHERE journey_id IS NOT NULL;
CREATE INDEX family_share_notification_idx ON family_share(notification_id) WHERE notification_id IS NOT NULL;

CREATE TABLE family_activity (
    id uuid PRIMARY KEY,
    contact_id uuid NOT NULL REFERENCES family_contact(id) ON DELETE CASCADE,
    actor_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    action text NOT NULL CHECK (action IN ('INVITED','ACCEPTED','REJECTED','REVOKED','SHARED','OPENED','ACKNOWLEDGED','STOPPED','HISTORY_CLEARED')),
    share_id uuid,
    kind text CHECK (kind IN ('LOCATION','JOURNEY','CHECK_IN','ALERT')),
    occurred_at timestamptz NOT NULL,
    share_expires_at timestamptz
);
CREATE INDEX family_activity_contact_idx ON family_activity(contact_id,occurred_at DESC);
CREATE INDEX family_activity_actor_idx ON family_activity(actor_id,action,occurred_at DESC);
CREATE INDEX family_activity_age_idx ON family_activity(occurred_at);
