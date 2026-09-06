-- Trigger functions are invoked by their triggers, never through the Data API.
revoke all on function public.validate_profile_affiliation() from public, anon, authenticated;
