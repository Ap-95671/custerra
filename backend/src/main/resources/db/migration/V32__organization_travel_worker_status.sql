ALTER TABLE worker_execution_status
    DROP CONSTRAINT worker_execution_status_job_check,
    ADD CONSTRAINT worker_execution_status_job_check
        CHECK (job IN ('journeys','notifications','organization_travel'));
