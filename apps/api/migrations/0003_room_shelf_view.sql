-- Epic #19: shelf view and shelf builder on the room, and more furniture materials.
-- SQLite can't change a CHECK constraint, so the room table is rebuilt with the wider wood list.
CREATE TABLE room_next (
  user_id       TEXT NOT NULL,
  id            TEXT NOT NULL,
  name          TEXT NOT NULL,
  wallpaper     TEXT NOT NULL,
  format        TEXT NOT NULL CHECK (format IN ('vinyl', 'cd', 'cassette')),
  updated_at    INTEGER NOT NULL,
  wood          TEXT NOT NULL DEFAULT 'walnut'
                CHECK (wood IN ('walnut', 'oak', 'ash', 'cherry', 'ebonised_oak', 'plywood', 'painted_metal')),
  side_b_pause  INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, id)
);
INSERT INTO room_next (user_id, id, name, wallpaper, format, updated_at, wood, side_b_pause)
  SELECT user_id, id, name, wallpaper, format, updated_at, wood, side_b_pause FROM room;
DROP TABLE room;
ALTER TABLE room_next RENAME TO room;

ALTER TABLE room ADD COLUMN layout TEXT NOT NULL DEFAULT 'covers' CHECK (layout IN ('covers', 'spines', 'bin'));
ALTER TABLE room ADD COLUMN shelf_frame TEXT NOT NULL DEFAULT 'cabinet' CHECK (shelf_frame IN ('cabinet', 'floating', 'iron', 'brass'));
ALTER TABLE room ADD COLUMN shelf_edge TEXT NOT NULL DEFAULT 'standard' CHECK (shelf_edge IN ('slim', 'standard', 'chunky'));
