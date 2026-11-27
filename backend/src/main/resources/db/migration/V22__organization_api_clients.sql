ALTER TABLE api_organization ADD COLUMN workspace_id uuid UNIQUE REFERENCES workspace_organization(id) ON DELETE CASCADE;
ALTER TABLE api_organization ALTER COLUMN owner_id DROP NOT NULL;
ALTER TABLE api_organization ADD CONSTRAINT api_organization_exactly_one_owner
    CHECK ((owner_id IS NOT NULL) <> (workspace_id IS NOT NULL));

ALTER TABLE api_client ADD COLUMN issued_by uuid REFERENCES user_account(id) ON DELETE SET NULL;
CREATE INDEX api_client_delegation_idx ON api_client(organization_id, issued_by) WHERE revoked_at IS NULL;
