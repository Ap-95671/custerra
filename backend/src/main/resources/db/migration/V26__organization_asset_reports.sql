CREATE TABLE organization_report_schedule (
    organization_id uuid PRIMARY KEY REFERENCES workspace_organization(id) ON DELETE CASCADE,
    cadence_hours smallint NOT NULL CHECK(cadence_hours IN (0,6,12,24)),
    next_run_at timestamptz,
    hazard_types text[] NOT NULL DEFAULT '{}',
    CHECK((cadence_hours=0)=(next_run_at IS NULL))
);
CREATE INDEX organization_report_schedule_due ON organization_report_schedule(next_run_at) WHERE cadence_hours>0;

CREATE TABLE organization_asset_report (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES workspace_organization(id) ON DELETE CASCADE,
    received_at timestamptz NOT NULL,
    finished_at timestamptz,
    lease_id uuid,
    lease_until timestamptz,
    attempts smallint NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
    status text NOT NULL CHECK(status IN ('QUEUED','RUNNING','READY','FAILED')),
    trigger_type text NOT NULL CHECK(trigger_type IN ('ON_DEMAND','SCHEDULED')),
    hazard_types text[] NOT NULL,
    report text,
    CHECK((status='RUNNING')=(lease_id IS NOT NULL AND lease_until IS NOT NULL)),
    CHECK((status='READY')=(report IS NOT NULL)),
    CHECK((status IN ('READY','FAILED'))=(finished_at IS NOT NULL))
);
CREATE UNIQUE INDEX organization_asset_report_one_active ON organization_asset_report(organization_id)
    WHERE status IN ('QUEUED','RUNNING');
CREATE INDEX organization_asset_report_tenant ON organization_asset_report(organization_id,received_at DESC,id);
CREATE INDEX organization_asset_report_due ON organization_asset_report(received_at,id) WHERE status IN ('QUEUED','RUNNING');
