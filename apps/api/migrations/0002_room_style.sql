-- Style sheet settings on the room (UX spec §11): furniture wood and the side B pause.
ALTER TABLE room ADD COLUMN wood TEXT NOT NULL DEFAULT 'walnut' CHECK (wood IN ('walnut', 'oak', 'ash'));
ALTER TABLE room ADD COLUMN side_b_pause INTEGER NOT NULL DEFAULT 1;
