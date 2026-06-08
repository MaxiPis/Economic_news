-- The first version stored topics and run statuses in Spanish.
update daily_rankings set topic = case topic
  when 'conflicto' then 'conflict' when 'diplomacia' then 'diplomacy' when 'elecciones' then 'elections'
  when 'politica' then 'politics' when 'protestas' then 'protests' when 'mercados' then 'markets'
  when 'comercio' then 'trade' when 'energia' then 'energy' when 'otro' then 'other' else topic end;

alter table job_runs drop constraint job_runs_status_check;
update job_runs set status = case status
  when 'en curso' then 'running' when 'completo' then 'completed'
  when 'con avisos' then 'completed_with_warnings' when 'fallido' then 'failed' else status end;
alter table job_runs alter column status set default 'running';
alter table job_runs add constraint job_runs_status_check
  check (status in ('running', 'completed', 'completed_with_warnings', 'failed'));
