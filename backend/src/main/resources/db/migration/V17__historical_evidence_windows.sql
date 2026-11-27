CREATE TABLE historical_evidence_window (
    start_day date NOT NULL,
    end_day date NOT NULL,
    retrieved_at timestamptz NOT NULL,
    payload jsonb NOT NULL,
    CONSTRAINT historical_evidence_date_order CHECK (end_day >= start_day AND end_day - start_day <= 89),
    PRIMARY KEY (start_day, end_day)
);

CREATE INDEX historical_evidence_window_retrieved_idx ON historical_evidence_window(retrieved_at);
