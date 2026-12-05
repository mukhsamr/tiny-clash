CREATE TABLE tournament_members (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 room_code TEXT NOT NULL,
 joined_at INTEGER NOT NULL,
 PRIMARY KEY (user_id, room_code)
);
CREATE INDEX tournament_members_room ON tournament_members(room_code);
