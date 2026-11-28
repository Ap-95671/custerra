CREATE TABLE journey_area_assessment_history (
    journey_id uuid NOT NULL REFERENCES monitored_journey(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    attempted_at timestamptz NOT NULL,
    trigger_type text NOT NULL CHECK (trigger_type IN ('MANUAL','MONITORING')),
    payload jsonb NOT NULL,
    PRIMARY KEY (journey_id,id)
);
CREATE INDEX journey_area_assessment_history_time ON journey_area_assessment_history(journey_id,attempted_at DESC,id);
CREATE TABLE journey_area_notice_seen (
    journey_id uuid NOT NULL REFERENCES monitored_journey(id) ON DELETE CASCADE,
    source text NOT NULL,
    event_key char(64) NOT NULL,
    expires_at timestamptz NOT NULL,
    PRIMARY KEY (journey_id,source,event_key)
);
