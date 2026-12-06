ALTER TABLE matches ADD COLUMN drawn INTEGER NOT NULL DEFAULT 0 CHECK(drawn IN (0,1));

DROP TRIGGER match_stats;
CREATE TRIGGER match_stats AFTER INSERT ON matches BEGIN
 UPDATE users SET played=played+1, wins=wins+(NEW.drawn=0 AND NEW.winner=0),
 ranked_played=ranked_played+NEW.ranked, ranked_wins=ranked_wins+NEW.ranked*(NEW.drawn=0 AND NEW.winner=0),
 points=points+NEW.ranked*(NEW.drawn=0 AND NEW.winner=0) WHERE id=NEW.p1_id;
 UPDATE users SET played=played+1, wins=wins+(NEW.drawn=0 AND NEW.winner=1),
 ranked_played=ranked_played+NEW.ranked, ranked_wins=ranked_wins+NEW.ranked*(NEW.drawn=0 AND NEW.winner=1),
 points=points+NEW.ranked*(NEW.drawn=0 AND NEW.winner=1) WHERE id=NEW.p2_id;
END;
