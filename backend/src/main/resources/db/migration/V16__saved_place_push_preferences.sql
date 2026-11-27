ALTER TABLE saved_location
    ADD COLUMN push_preferences jsonb NOT NULL
        DEFAULT '{"enabled":false,"quietHours":null,"allowCriticalDuringQuietHours":false}'::jsonb,
    ADD COLUMN watch_area_version bigint NOT NULL DEFAULT 0,
    ADD CONSTRAINT saved_location_push_preferences_object
        CHECK (jsonb_typeof(push_preferences) = 'object');
