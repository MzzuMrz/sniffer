-- Rule 5: a snapshot is never overwritten. Inserts and deletes (with the session) are allowed;
-- an UPDATE fails whoever issues it.
CREATE FUNCTION snapshots_forbid_update() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'snapshots are immutable (rule 5): % cannot be updated', OLD.public_id;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER snapshots_no_update BEFORE UPDATE ON snapshots
  FOR EACH ROW EXECUTE FUNCTION snapshots_forbid_update();
