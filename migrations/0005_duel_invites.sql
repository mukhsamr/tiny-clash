CREATE TABLE duel_invites (
 id TEXT PRIMARY KEY,
 sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 room_code TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX duel_invites_recipient ON duel_invites(recipient_id, expires_at);
CREATE INDEX duel_invites_expiry ON duel_invites(expires_at);
