-- Schema v1 (docs/04-technical-implementation-plan.md, "Storage"; conventions in ADR-002).
-- Server-side, every user table carries user_id and is keyed by (user_id, id): imported record ids
-- are Spotify URIs, which are the same for every user.
-- Timestamps are epoch milliseconds (INTEGER). Booleans are 0/1.

CREATE TABLE user (
  spotify_id    TEXT PRIMARY KEY,
  display_name  TEXT,
  created_at    INTEGER NOT NULL,
  rev           INTEGER NOT NULL DEFAULT 0  -- last change_log rev for this user
);

CREATE TABLE record (
  user_id        TEXT NOT NULL,
  id             TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('album', 'mixtape')),
  title          TEXT NOT NULL,
  artist         TEXT NOT NULL,
  upc            TEXT,
  isrc_first     TEXT,
  year_original  INTEGER,
  cover_url      TEXT,
  added_at       INTEGER NOT NULL,
  status         TEXT NOT NULL CHECK (status IN ('saved', 'gone', 'removed')),
  shelf_id       TEXT,           -- NULL = on the table. One album, one place.
  position       TEXT NOT NULL,
  notes          TEXT,
  updated_at     INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX record_shelf ON record (user_id, shelf_id, position);
CREATE INDEX record_upc ON record (upc);

CREATE TABLE record_link (
  user_id     TEXT NOT NULL,
  record_id   TEXT NOT NULL,
  service     TEXT NOT NULL CHECK (service IN ('spotify', 'apple', 'navidrome')),
  uri         TEXT NOT NULL,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, record_id, service)
);

CREATE TABLE room (
  user_id     TEXT NOT NULL,
  id          TEXT NOT NULL,
  name        TEXT NOT NULL,
  wallpaper   TEXT NOT NULL,
  format      TEXT NOT NULL CHECK (format IN ('vinyl', 'cd', 'cassette')),
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE shelf (
  user_id     TEXT NOT NULL,
  id          TEXT NOT NULL,
  room_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('shelf', 'crate')),
  position    TEXT NOT NULL,
  locked      INTEGER NOT NULL DEFAULT 0,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE separator (
  user_id     TEXT NOT NULL,
  id          TEXT NOT NULL,
  shelf_id    TEXT NOT NULL,
  label       TEXT NOT NULL,
  kind        TEXT NOT NULL,
  position    TEXT NOT NULL,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE stack (
  user_id     TEXT NOT NULL,
  id          TEXT NOT NULL,
  name        TEXT NOT NULL,
  position    TEXT NOT NULL,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE stack_item (
  user_id     TEXT NOT NULL,
  id          TEXT NOT NULL,
  stack_id    TEXT NOT NULL,
  position    TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('record', 'stack')),
  ref         TEXT NOT NULL,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX stack_item_stack ON stack_item (user_id, stack_id, position);

-- Shared MusicBrainz cache, not per user (contains no Spotify data).
CREATE TABLE catalog_record (
  upc           TEXT PRIMARY KEY,
  mbid          TEXT,
  year          INTEGER,
  country       TEXT,
  release_type  TEXT,
  tags_json     TEXT NOT NULL DEFAULT '[]',
  fetched_at    INTEGER NOT NULL
);

CREATE TABLE plan (
  user_id     TEXT NOT NULL,
  id          TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  brief       TEXT NOT NULL,
  json        TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('draft', 'applied', 'discarded')),
  PRIMARY KEY (user_id, id)
);

CREATE TABLE change_log (
  user_id      TEXT NOT NULL,
  rev          INTEGER NOT NULL,
  table_name   TEXT NOT NULL,
  row_id       TEXT NOT NULL,
  fields_json  TEXT NOT NULL,
  updated_at   INTEGER NOT NULL,
  device_id    TEXT NOT NULL,
  PRIMARY KEY (user_id, rev)
);
