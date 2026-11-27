CREATE TABLE workspace_organization (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    name varchar(100) NOT NULL CHECK (length(trim(name)) BETWEEN 3 AND 100),
    created_at timestamptz NOT NULL
);
CREATE INDEX workspace_organization_owner_idx ON workspace_organization(owner_id);

CREATE TABLE organization_member (
    organization_id uuid NOT NULL REFERENCES workspace_organization(id) ON DELETE CASCADE,
    account_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('ADMIN','ANALYST','VIEWER')),
    joined_at timestamptz NOT NULL,
    PRIMARY KEY (organization_id,account_id)
);
CREATE INDEX organization_member_account_idx ON organization_member(account_id,organization_id);

CREATE TABLE organization_invitation (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES workspace_organization(id) ON DELETE CASCADE,
    inviter_id uuid REFERENCES user_account(id) ON DELETE SET NULL,
    invitee_id uuid NOT NULL REFERENCES user_account(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('ADMIN','ANALYST','VIEWER')),
    status text NOT NULL CHECK (status IN ('PENDING','ACCEPTED','DECLINED','CANCELLED','EXPIRED')),
    expires_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX organization_pending_invitation_idx ON organization_invitation(organization_id,invitee_id) WHERE status='PENDING';
CREATE INDEX organization_invitee_idx ON organization_invitation(invitee_id,expires_at DESC);

CREATE TABLE organization_asset (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES workspace_organization(id) ON DELETE CASCADE,
    name varchar(100) NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
    latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    radius_km double precision NOT NULL CHECK (radius_km BETWEEN 1 AND 1000),
    created_at timestamptz NOT NULL
);
CREATE INDEX organization_asset_tenant_idx ON organization_asset(organization_id,name,id);

CREATE TABLE organization_audit (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES workspace_organization(id) ON DELETE CASCADE,
    actor_id uuid REFERENCES user_account(id) ON DELETE SET NULL,
    action text NOT NULL,
    subject_id uuid,
    occurred_at timestamptz NOT NULL
);
CREATE INDEX organization_audit_tenant_idx ON organization_audit(organization_id,occurred_at DESC,id);
CREATE INDEX organization_audit_age_idx ON organization_audit(occurred_at);
