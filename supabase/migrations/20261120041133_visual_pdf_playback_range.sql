-- The API also checks each position against the revision's actual running time.
alter table public.curve_visual_progress
  drop constraint curve_visual_progress_position_ms_check,
  add constraint curve_visual_progress_position_ms_check check (position_ms between 0 and 11520000);
