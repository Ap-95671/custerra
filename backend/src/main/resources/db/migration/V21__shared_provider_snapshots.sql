CREATE TABLE provider_snapshot_cache (
    scope varchar(16) PRIMARY KEY CHECK (scope ~ '^(NWS(:[A-Z]{2})?|EONET)$'),
    payload bytea CHECK (octet_length(payload) BETWEEN 1 AND 12000000),
    etag varchar(255),
    retrieved_at timestamptz,
    lease_id uuid,
    lease_until timestamptz,
    CHECK ((payload IS NULL) = (retrieved_at IS NULL)),
    CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);

CREATE TABLE provider_request_budget (
    source varchar(8) PRIMARY KEY CHECK(source IN ('NWS','EONET')),
    next_allowed_at timestamptz NOT NULL
);
