ALTER TABLE saved_location
    ADD COLUMN notifications_opt_in boolean NOT NULL DEFAULT false,
    ADD COLUMN notification_hazards jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN notification_minimum_severity varchar(20) NOT NULL DEFAULT 'UNKNOWN',
    ADD CONSTRAINT saved_location_notification_hazards CHECK (jsonb_typeof(notification_hazards) = 'array'),
    ADD CONSTRAINT saved_location_notification_severity CHECK (notification_minimum_severity IN ('UNKNOWN', 'LOW', 'MODERATE', 'HIGH', 'CRITICAL'));

ALTER TABLE notification_item
    DROP CONSTRAINT notification_item_id_fkey,
    ALTER COLUMN journey_id DROP NOT NULL,
    ADD COLUMN journey_notice_id uuid GENERATED ALWAYS AS (CASE WHEN journey_id IS NOT NULL THEN id END) STORED,
    ADD COLUMN location_id uuid REFERENCES saved_location(id) ON DELETE CASCADE,
    ADD FOREIGN KEY (journey_notice_id) REFERENCES journey_notice(id) ON DELETE CASCADE,
    ADD CONSTRAINT notification_item_one_target CHECK ((journey_id IS NULL) <> (location_id IS NULL));

CREATE INDEX notification_item_journey_notice_idx ON notification_item(journey_notice_id) WHERE journey_notice_id IS NOT NULL;
CREATE INDEX notification_item_location_idx ON notification_item(location_id) WHERE location_id IS NOT NULL;
