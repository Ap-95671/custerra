CREATE TABLE organization_travel_portfolio (
    organization_id uuid NOT NULL REFERENCES workspace_organization(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    name varchar(100) NOT NULL CHECK (length(trim(name)) BETWEEN 3 AND 100),
    created_at timestamptz NOT NULL,
    cadence_hours smallint NOT NULL DEFAULT 0 CHECK (cadence_hours IN (0,6,12,24)),
    hazards text[] NOT NULL DEFAULT '{}',
    notify_in_workspace boolean NOT NULL DEFAULT false,
    next_run_at timestamptz,
    lease_id uuid,
    lease_until timestamptz,
    assessment jsonb,
    last_error text,
    PRIMARY KEY (organization_id,id),
    CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);
CREATE INDEX organization_travel_due ON organization_travel_portfolio(next_run_at,organization_id,id)
    WHERE next_run_at IS NOT NULL;

CREATE TABLE organization_travel_share (
    organization_id uuid NOT NULL,
    portfolio_id uuid NOT NULL,
    journey_id uuid NOT NULL REFERENCES monitored_journey(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    consented_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK (expires_at>consented_at),
    PRIMARY KEY (organization_id,portfolio_id,journey_id),
    FOREIGN KEY (organization_id,portfolio_id) REFERENCES organization_travel_portfolio(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX organization_travel_share_owner ON organization_travel_share(owner_id,organization_id);
CREATE INDEX organization_travel_share_expiry ON organization_travel_share(expires_at);
CREATE INDEX organization_travel_share_journey ON organization_travel_share(journey_id);
