-- Migração de avanço automático da Copa Musical
-- Execute no Supabase SQL Editor depois de confirmar que as tabelas public.matches,
-- public.votes e public.participants já existem.

create or replace function public.advance_copa_round(p_round integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_participants integer;
  v_matches integer;
  v_votes integer;
  v_ties integer;
  v_winners jsonb[];
  v_next_round integer := p_round + 1;
  i integer;
begin
  if p_round < 0 or p_round > 3 then
    raise exception 'Fase inválida.';
  end if;

  select count(*) into v_participants from public.participants;
  if v_participants = 0 then
    raise exception 'Ainda não há participantes cadastrados.';
  end if;

  select count(*) into v_matches
  from public.matches where round = p_round;

  if v_matches = 0 then
    raise exception 'Não há confrontos cadastrados nesta fase.';
  end if;

  if exists (select 1 from public.matches where round = v_next_round) then
    raise exception 'A próxima fase já foi criada.';
  end if;

  select count(*) into v_votes
  from public.matches m
  where m.round = p_round
    and (select count(distinct v.voter_id)
         from public.votes v where v.match_id = m.id) = v_participants;

  if v_votes <> v_matches then
    raise exception 'Ainda faltam votos: % de % confrontos completos.', v_votes, v_matches;
  end if;

  select count(*) into v_ties
  from public.matches m
  where m.round = p_round
    and (select count(*) from public.votes v
         where v.match_id = m.id and v.side = 'a')
      = (select count(*) from public.votes v
         where v.match_id = m.id and v.side = 'b');

  if v_ties > 0 then
    raise exception 'Há % confronto(s) empatado(s). Resolva os empates antes de avançar.', v_ties;
  end if;

  select array_agg(
    case when a.votes_a > a.votes_b then m.track_a else m.track_b end
    order by m.match_index
  )
  into v_winners
  from public.matches m
  cross join lateral (
    select
      count(*) filter (where v.side = 'a') as votes_a,
      count(*) filter (where v.side = 'b') as votes_b
    from public.votes v where v.match_id = m.id
  ) a
  where m.round = p_round;

  for i in 1..(array_length(v_winners, 1) / 2) loop
    insert into public.matches(round, match_index, track_a, track_b)
    values (
      v_next_round,
      i - 1,
      v_winners[(i * 2) - 1],
      v_winners[i * 2]
    );
  end loop;

  return format('Fase %s encerrada. %s novos confrontos criados.', p_round + 1, array_length(v_winners, 1) / 2);
end;
$$;

grant execute on function public.advance_copa_round(integer) to anon, authenticated;
