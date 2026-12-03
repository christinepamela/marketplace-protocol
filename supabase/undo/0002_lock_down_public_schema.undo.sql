-- EMERGENCY UNDO for 0002 (S45). Re-opens the public API to anon and authenticated.
-- Only run if something that legitimately needed the anon key broke, and tell Claude first.
-- It does not switch row-level security off, so tables stay protected by their policies.
grant all on all tables    in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;
