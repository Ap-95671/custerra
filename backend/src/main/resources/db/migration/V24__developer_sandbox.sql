CREATE TABLE sandbox_api_client (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES api_organization(id) ON DELETE CASCADE,
    issued_by uuid REFERENCES user_account(id) ON DELETE SET NULL,
    name varchar(80) NOT NULL,
    key_hash char(64) NOT NULL UNIQUE,
    key_suffix varchar(8) NOT NULL,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    last_used_at timestamptz,
    scopes text NOT NULL
);
CREATE INDEX sandbox_api_client_org ON sandbox_api_client (organization_id,issued_by);

CREATE TABLE sandbox_api_usage_bucket (
    organization_id uuid NOT NULL REFERENCES api_organization(id) ON DELETE CASCADE,
    window_start timestamptz NOT NULL,
    window_kind varchar(8) NOT NULL CHECK (window_kind IN ('DAY','MINUTE')),
    requests integer NOT NULL CHECK (requests>=0),
    PRIMARY KEY (organization_id,window_start,window_kind)
);
CREATE INDEX sandbox_api_bucket_retention ON sandbox_api_usage_bucket (window_start);

CREATE TABLE sandbox_api_usage_record (
    id uuid PRIMARY KEY,
    client_id uuid NOT NULL REFERENCES sandbox_api_client(id) ON DELETE CASCADE,
    started_at timestamptz NOT NULL,
    endpoint varchar(40) NOT NULL,
    status integer,
    duration_ms bigint
);
CREATE INDEX sandbox_api_record_client ON sandbox_api_usage_record (client_id,started_at DESC);
CREATE INDEX sandbox_api_record_retention ON sandbox_api_usage_record (started_at);
