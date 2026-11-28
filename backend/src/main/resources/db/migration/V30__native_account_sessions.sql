CREATE TABLE native_account_session (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    access_hash char(64) NOT NULL UNIQUE,
    refresh_hash char(64) NOT NULL UNIQUE,
    created_at timestamptz NOT NULL,
    access_until timestamptz NOT NULL,
    refresh_until timestamptz NOT NULL,
    CHECK (access_until<=refresh_until AND refresh_until>created_at)
);
CREATE INDEX native_session_owner ON native_account_session(account_id,created_at DESC);
CREATE INDEX native_session_expiry ON native_account_session(refresh_until);
