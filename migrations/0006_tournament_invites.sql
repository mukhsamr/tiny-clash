ALTER TABLE duel_invites ADD COLUMN kind TEXT NOT NULL DEFAULT 'duel' CHECK (kind IN ('duel', 'tournament'));
CREATE INDEX duel_invites_room ON duel_invites(kind, room_code);
