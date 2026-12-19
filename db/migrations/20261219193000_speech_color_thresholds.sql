create or replace function public.is_valid_speech_color_thresholds(p_val jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_key text;
  v_entry jsonb;
  v_good numeric;
  v_warn numeric;
begin
  if p_val is null or jsonb_typeof(p_val) <> 'object' then
    return false;
  end if;

  foreach v_key in array array['default', 'A2', 'B1', 'B2'] loop
    v_entry := p_val -> v_key;
    if v_entry is null or jsonb_typeof(v_entry) <> 'object' then
      return false;
    end if;
    if jsonb_typeof(v_entry -> 'good') <> 'number' or jsonb_typeof(v_entry -> 'warn') <> 'number' then
      return false;
    end if;
    v_good := (v_entry ->> 'good')::numeric;
    v_warn := (v_entry ->> 'warn')::numeric;
    if v_good <> trunc(v_good) or v_warn <> trunc(v_warn) then
      return false;
    end if;
    if v_warn < 1 or v_good > 100 or v_warn >= v_good then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

alter table public.ai_setting
  add column speech_color_thresholds jsonb not null
    default '{"default":{"good":80,"warn":60},"A2":{"good":70,"warn":50},"B1":{"good":80,"warn":60},"B2":{"good":80,"warn":60}}'::jsonb
    check (public.is_valid_speech_color_thresholds(speech_color_thresholds));
