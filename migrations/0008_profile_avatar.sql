ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT 'rock' CHECK (avatar IN ('rock','paper','scissors'));
