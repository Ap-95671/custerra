CREATE TABLE api_billing_plan (
    code text PRIMARY KEY CHECK (code IN ('DEVELOPMENT','STANDARD','SANDBOX')),
    environment text NOT NULL CHECK (environment IN ('LIVE','SANDBOX')),
    name text NOT NULL,
    requests_per_day integer NOT NULL CHECK (requests_per_day BETWEEN 1 AND 100000),
    requests_per_minute integer NOT NULL CHECK (requests_per_minute BETWEEN 1 AND 1000),
    CHECK ((environment='SANDBOX')=(code='SANDBOX'))
);
INSERT INTO api_billing_plan VALUES
    ('DEVELOPMENT','LIVE','Development',100,20),
    ('STANDARD','LIVE','Standard',10000,120),
    ('SANDBOX','SANDBOX','Sandbox',500,60);
CREATE TABLE api_plan_feature (
    plan_code text NOT NULL REFERENCES api_billing_plan(code),
    operation text NOT NULL CHECK (operation IN ('nearby','location','route')),
    enabled boolean NOT NULL,
    PRIMARY KEY (plan_code,operation)
);
INSERT INTO api_plan_feature
SELECT code,operation,true FROM api_billing_plan CROSS JOIN unnest(ARRAY['nearby','location','route']) AS operation;

CREATE TABLE api_subscription_state (
    organization_id uuid NOT NULL REFERENCES api_organization(id) ON DELETE CASCADE,
    environment text NOT NULL CHECK (environment IN ('LIVE','SANDBOX')),
    status text NOT NULL CHECK (status IN ('ACTIVE','SUSPENDED','ENDED')),
    changed_at timestamptz NOT NULL,
    PRIMARY KEY (organization_id,environment)
);

CREATE TABLE api_entitlement_audit (
    id uuid PRIMARY KEY,
    organization_id uuid REFERENCES api_organization(id) ON DELETE CASCADE,
    plan_code text REFERENCES api_billing_plan(code),
    environment text NOT NULL CHECK (environment IN ('LIVE','SANDBOX')),
    changed_at timestamptz NOT NULL,
    action text NOT NULL,
    before_state jsonb NOT NULL,
    after_state jsonb NOT NULL
);
CREATE INDEX api_entitlement_audit_tenant ON api_entitlement_audit(organization_id,changed_at DESC);

CREATE TABLE api_billing_ledger (
    organization_id uuid NOT NULL REFERENCES api_organization(id) ON DELETE CASCADE,
    environment text NOT NULL CHECK (environment IN ('LIVE','SANDBOX')),
    usage_date date NOT NULL,
    admitted_requests integer NOT NULL CHECK (admitted_requests>0),
    recorded_at timestamptz NOT NULL,
    PRIMARY KEY (organization_id,environment,usage_date)
);

CREATE TABLE api_invoice_draft (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES api_organization(id) ON DELETE CASCADE,
    environment text NOT NULL CHECK (environment IN ('LIVE','SANDBOX')),
    period_start date NOT NULL,
    period_end date NOT NULL CHECK (period_end>period_start),
    admitted_requests bigint NOT NULL CHECK (admitted_requests>=0),
    created_at timestamptz NOT NULL,
    UNIQUE (organization_id,environment,period_start,period_end)
);
