CREATE TABLE android_push_devices (
 token TEXT PRIMARY KEY,
 session_hash TEXT NOT NULL UNIQUE REFERENCES sessions(token_hash) ON DELETE CASCADE
);
