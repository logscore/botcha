-- Initialize PostgreSQL schema for botcha tests
CREATE TABLE IF NOT EXISTS botcha_sessions (
    id VARCHAR(21) PRIMARY KEY,
    answer VARCHAR(255) NOT NULL,
    seed VARCHAR(255) NOT NULL,
    challenge_type VARCHAR(50) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_botcha_sessions_expires ON botcha_sessions(expires_at);
