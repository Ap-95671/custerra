CREATE TABLE webhook_endpoint (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES workspace_organization(id) ON DELETE CASCADE,
    issued_by uuid REFERENCES user_account(id) ON DELETE SET NULL,
    destination varchar(400) NOT NULL,
    state text NOT NULL CHECK (state IN ('PENDING','VERIFIED','REVOKED')),
    challenge_hash bytea,
    challenge_expires timestamptz,
    verify_after timestamptz NOT NULL,
    wrapped_secret bytea,
    key_version integer NOT NULL CHECK (key_version > 0),
    subscriptions text[] NOT NULL CHECK (cardinality(subscriptions) BETWEEN 1 AND 3),
    created_at timestamptz NOT NULL,
    verified_at timestamptz,
    CONSTRAINT webhook_endpoint_scope UNIQUE (organization_id,id),
    CHECK ((state='REVOKED') = (wrapped_secret IS NULL)),
    CHECK ((state='PENDING') = (challenge_hash IS NOT NULL AND challenge_expires IS NOT NULL))
);
CREATE UNIQUE INDEX webhook_endpoint_active_destination ON webhook_endpoint (organization_id,destination)
    WHERE state<>'REVOKED';
CREATE INDEX webhook_endpoint_actor ON webhook_endpoint (organization_id,issued_by);

CREATE TABLE webhook_delivery (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL,
    endpoint_id uuid NOT NULL,
    event_id uuid NOT NULL,
    event_type varchar(40) NOT NULL,
    body text NOT NULL CHECK (octet_length(body)<=4096),
    state text NOT NULL CHECK (state IN ('PENDING','LEASED','DELIVERED','DEAD','CANCELLED')),
    available_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL,
    finished_at timestamptz,
    claim_id uuid,
    lease_until timestamptz,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts>=0),
    round_attempts integer NOT NULL DEFAULT 0 CHECK (round_attempts BETWEEN 0 AND 6),
    replays integer NOT NULL DEFAULT 0 CHECK (replays BETWEEN 0 AND 3),
    FOREIGN KEY (organization_id,endpoint_id) REFERENCES webhook_endpoint(organization_id,id) ON DELETE CASCADE,
    UNIQUE (endpoint_id,event_id),
    CHECK ((state='LEASED') = (claim_id IS NOT NULL AND lease_until IS NOT NULL)),
    CHECK ((state IN ('DELIVERED','DEAD','CANCELLED')) = (finished_at IS NOT NULL))
);
CREATE INDEX webhook_delivery_pending ON webhook_delivery (available_at,id) WHERE state='PENDING';
CREATE INDEX webhook_delivery_expiring ON webhook_delivery (lease_until,id) WHERE state='LEASED';
CREATE INDEX webhook_delivery_history ON webhook_delivery (organization_id,endpoint_id,created_at DESC);
CREATE INDEX webhook_delivery_retention ON webhook_delivery (finished_at) WHERE finished_at IS NOT NULL;

CREATE TABLE webhook_attempt (
    delivery_id uuid NOT NULL REFERENCES webhook_delivery(id) ON DELETE CASCADE,
    attempt integer NOT NULL,
    started_at timestamptz NOT NULL,
    finished_at timestamptz,
    result varchar(32) NOT NULL,
    http_status integer CHECK (http_status BETWEEN 100 AND 599),
    PRIMARY KEY (delivery_id,attempt)
);

CREATE TABLE webhook_daily_budget (
    organization_id uuid NOT NULL REFERENCES workspace_organization(id) ON DELETE CASCADE,
    day date NOT NULL,
    attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 120),
    PRIMARY KEY (organization_id,day)
);
