CREATE TABLE community_moderator_change (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    changed_at timestamptz NOT NULL,
    action text NOT NULL CHECK (action IN ('GRANTED','REVOKED'))
);
CREATE INDEX community_moderator_change_time ON community_moderator_change(changed_at DESC,id);
