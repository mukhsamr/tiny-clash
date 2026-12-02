CREATE TABLE users (
 id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE,
 password_hash TEXT NOT NULL, salt TEXT NOT NULL, created_at INTEGER NOT NULL,
 played INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0,
 ranked_played INTEGER NOT NULL DEFAULT 0, ranked_wins INTEGER NOT NULL DEFAULT 0,
 points INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX leaderboard_idx ON users(points DESC, ranked_wins DESC, username ASC) WHERE ranked_played > 0;
CREATE TABLE sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE matches (
 id TEXT PRIMARY KEY, ended_at INTEGER NOT NULL,
 p1_id TEXT REFERENCES users(id), p2_id TEXT REFERENCES users(id),
 p1_name TEXT NOT NULL, p2_name TEXT NOT NULL,
 winner INTEGER NOT NULL CHECK(winner IN (0,1)), ranked INTEGER NOT NULL CHECK(ranked IN (0,1)),
 rounds INTEGER NOT NULL, p1_damage INTEGER NOT NULL, p2_damage INTEGER NOT NULL
);
CREATE INDEX matches_p1 ON matches(p1_id, ended_at DESC, id DESC);
CREATE INDEX matches_p2 ON matches(p2_id, ended_at DESC, id DESC);
-- A match ID is unique. INSERT OR IGNORE retries never fire this trigger twice.
CREATE TRIGGER match_stats AFTER INSERT ON matches BEGIN
 UPDATE users SET played=played+1, wins=wins+(NEW.winner=0),
 ranked_played=ranked_played+NEW.ranked, ranked_wins=ranked_wins+NEW.ranked*(NEW.winner=0),
 points=points+3*NEW.ranked*(NEW.winner=0) WHERE id=NEW.p1_id;
 UPDATE users SET played=played+1, wins=wins+(NEW.winner=1),
 ranked_played=ranked_played+NEW.ranked, ranked_wins=ranked_wins+NEW.ranked*(NEW.winner=1),
 points=points+3*NEW.ranked*(NEW.winner=1) WHERE id=NEW.p2_id;
END;
