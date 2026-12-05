ALTER TABLE sessions ADD COLUMN seen_at INTEGER;
CREATE INDEX sessions_presence ON sessions(user_id, seen_at);

CREATE TABLE follows (
 follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 followed_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 PRIMARY KEY (follower_id, followed_id),
 CHECK (follower_id <> followed_id)
);
CREATE INDEX follows_incoming ON follows(followed_id, follower_id);
