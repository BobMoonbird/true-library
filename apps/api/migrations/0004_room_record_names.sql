-- Style sheet: show record names under records on shelves and in the dock (on by default).
ALTER TABLE room ADD COLUMN show_record_names INTEGER NOT NULL DEFAULT 1;
