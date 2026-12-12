-- Hogwarts Winterspiele: Tabellen fuer Sessions, Ranglisten und Schnatz-Runden
create table if not exists hp_scores (
  id bigint generated always as identity primary key,
  session text not null,
  player_id uuid not null,
  name text not null check (char_length(name) between 1 and 24),
  house text not null check (house in ('g','s','h','r')),
  game text not null check (game in ('walzer','schnee','post','trank','see','schnatz','hippo','duell','quidditch')),
  score int not null check (score between 0 and 100000),
  created_at timestamptz not null default now()
);
create index if not exists hp_scores_session on hp_scores(session);

create table if not exists hp_rounds (
  id bigint generated always as identity primary key,
  session text not null,
  seed int not null,
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists hp_rounds_session on hp_rounds(session, id desc);

-- Primaerschluessel auf round_id: nur der erste Fang pro Runde wird angenommen
create table if not exists hp_catches (
  round_id bigint primary key references hp_rounds(id) on delete cascade,
  session text not null,
  player_id uuid not null,
  name text not null,
  house text not null,
  created_at timestamptz not null default now()
);

alter table hp_scores enable row level security;
alter table hp_rounds enable row level security;
alter table hp_catches enable row level security;
create policy hp_scores_read on hp_scores for select to anon using (true);
create policy hp_scores_add on hp_scores for insert to anon with check (true);
create policy hp_rounds_read on hp_rounds for select to anon using (true);
create policy hp_catches_read on hp_catches for select to anon using (true);
create policy hp_catches_add on hp_catches for insert to anon with check (true);

create or replace function hp_now() returns timestamptz language sql stable as $$ select now() $$;

-- Liefert die laufende Schnatz-Runde der Session oder legt eine neue an (Start in 8 Sekunden)
create or replace function hp_start_round(p_session text) returns hp_rounds
language plpgsql security definer set search_path = public as $$
declare r hp_rounds;
begin
  perform pg_advisory_xact_lock(hashtext(p_session));
  select x.* into r from hp_rounds x
   where x.session = p_session and x.starts_at > now() - interval '125 seconds'
     and not exists (select 1 from hp_catches c where c.round_id = x.id)
   order by x.id desc limit 1;
  if found then return r; end if;
  insert into hp_rounds(session, seed, starts_at)
  values (p_session, (random()*2147483646)::int, now() + interval '8 seconds')
  returning * into r;
  return r;
end $$;
grant execute on function hp_now() to anon;
grant execute on function hp_start_round(text) to anon;

-- Kompakte Rangliste fuer viele Spieler: eine Anfrage liefert Hauspunkte, die besten 20 je Spiel,
-- den eigenen Platz und die laufende Schnatz-Runde. So bleibt die Datenmenge auch mit 100 Handys klein.
create or replace function hp_board(p_session text, p_player uuid) returns json
language sql stable security definer set search_path = public as $$
with best as (select player_id, max(name) as name, max(house) as house, game, max(score) as score from hp_scores where session = p_session and game <> 'schnatz' group by player_id, game),
pts as (select b.*, row_number() over (partition by game order by score desc, player_id) as rk from best b),
pp as (select *, case when rk <= 14 then (array[25,20,16,13,11,10,9,8,7,6,5,4,3,2])[rk] else 1 end as p from pts),
sn as (select player_id, max(name) as name, max(house) as house, sum(score)::int as s from hp_scores where session = p_session and game = 'schnatz' group by player_id),
agg as (select player_id, max(name) as name, max(house) as house, sum(p)::int as p from pp group by player_id),
tot as (select coalesce(a.player_id, sn.player_id) as player_id, coalesce(a.name, sn.name) as name, coalesce(a.house, sn.house) as house, coalesce(a.p, 0) + coalesce(sn.s, 0) as v from agg a full join sn on sn.player_id = a.player_id),
totr as (select *, row_number() over (order by v desc, player_id) as rk from tot)
select json_build_object(
  'house', (select coalesce(json_object_agg(house, v), '{}'::json) from (select house, sum(v)::int as v from tot group by house) h),
  'players', (select count(*) from tot),
  'all', (select coalesce(json_agg(json_build_object('id', player_id, 'n', name, 'h', house, 'v', v, 'r', rk) order by rk), '[]'::json) from totr where rk <= 20 or player_id = p_player),
  'games', (select coalesce(json_object_agg(game, l), '{}'::json) from (select game, json_agg(json_build_object('id', player_id, 'n', name, 'h', house, 'v', score, 'r', rk) order by rk) as l from pp where rk <= 20 or player_id = p_player group by game) g),
  'cnt', (select coalesce(json_object_agg(game, c), '{}'::json) from (select game, count(*) as c from best group by game) q),
  'schnatz', (select coalesce(json_agg(json_build_object('id', player_id, 'n', name, 'h', house, 'v', s) order by s desc), '[]'::json) from sn),
  'round', (select json_build_object('id', r.id, 'seed', r.seed, 'starts_at', r.starts_at) from hp_rounds r where r.session = p_session and r.starts_at > now() - interval '122 seconds' and not exists (select 1 from hp_catches c where c.round_id = r.id) order by r.id desc limit 1)
) $$;
grant execute on function hp_board(text, uuid) to anon;

-- Partien fuer das Zauberduell (und spaeter Quidditch): Lobby, Mitspieler, Treffer
create table if not exists hp_matches (id bigint generated always as identity primary key, session text not null, game text not null, size int not null, seed int not null, starts_at timestamptz, created_at timestamptz not null default now());
create index if not exists hp_matches_open on hp_matches(session, game, id desc);
create table if not exists hp_match_players (match_id bigint not null references hp_matches(id) on delete cascade, player_id uuid not null, name text not null, house text not null, team int not null, joined_at timestamptz not null default now(), primary key (match_id, player_id));
-- Primaerschluessel (match_id, round): pro Symbol zaehlt nur der erste Treffer
create table if not exists hp_duel_hits (match_id bigint not null references hp_matches(id) on delete cascade, round int not null, player_id uuid not null, dmg int not null check (dmg between 0 and 25), created_at timestamptz not null default now(), primary key (match_id, round));
alter table hp_matches enable row level security; alter table hp_match_players enable row level security; alter table hp_duel_hits enable row level security;
create policy hp_matches_read on hp_matches for select to anon using (true);
create policy hp_match_players_read on hp_match_players for select to anon using (true);
create policy hp_duel_hits_read on hp_duel_hits for select to anon using (true);
create policy hp_duel_hits_add on hp_duel_hits for insert to anon with check (exists (select 1 from hp_match_players p where p.match_id = hp_duel_hits.match_id and p.player_id = hp_duel_hits.player_id));
create or replace function hp_join_match(p_session text, p_game text, p_size int, p_player uuid, p_name text, p_house text) returns json
language plpgsql security definer set search_path = public as $$
declare m hp_matches; n int;
begin
  perform pg_advisory_xact_lock(hashtext(p_session || ':' || p_game));
  select x.* into m from hp_matches x join hp_match_players p on p.match_id = x.id
   where x.session = p_session and x.game = p_game and p.player_id = p_player and x.created_at > now() - interval '15 minutes' and (x.starts_at is null or x.starts_at > now() - interval '10 seconds') order by x.id desc limit 1;
  if not found then
    select x.* into m from hp_matches x where x.session = p_session and x.game = p_game and x.size = p_size and x.starts_at is null and x.created_at > now() - interval '5 minutes'
      and exists (select 1 from hp_match_players p where p.match_id = x.id) order by x.id limit 1;
    if not found then insert into hp_matches(session, game, size, seed) values (p_session, p_game, p_size, (random() * 2147483646)::int) returning * into m; end if;
    select count(*) into n from hp_match_players where match_id = m.id;
    insert into hp_match_players(match_id, player_id, name, house, team) values (m.id, p_player, left(p_name, 24), p_house, n % 2);
    if n + 1 >= m.size then update hp_matches set starts_at = now() + interval '4 seconds' where id = m.id returning * into m; end if;
  end if;
  return json_build_object('id', m.id, 'seed', m.seed, 'size', m.size, 'starts_at', m.starts_at,
    'players', (select json_agg(json_build_object('id', player_id, 'n', name, 'h', house, 'team', team) order by joined_at) from hp_match_players where match_id = m.id));
end $$;
create or replace function hp_leave_match(p_match bigint, p_player uuid) returns void language sql security definer set search_path = public as $$
  delete from hp_match_players where match_id = p_match and player_id = p_player and exists (select 1 from hp_matches where id = p_match and starts_at is null) $$;
-- Rangliste plus offene Partien fuer die Anzeige im Hub
create or replace function hp_board2(p_session text, p_player uuid) returns json language sql stable security definer set search_path = public as $$
  select (hp_board(p_session, p_player)::jsonb || jsonb_build_object('open', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'game', x.game, 'size', x.size,
    'n', (select count(*) from hp_match_players p where p.match_id = x.id), 'by', (select name from hp_match_players p where p.match_id = x.id order by joined_at limit 1))), '[]'::jsonb)
    from hp_matches x where x.session = p_session and x.starts_at is null and x.created_at > now() - interval '5 minutes'
      and exists (select 1 from hp_match_players p where p.match_id = x.id and p.player_id <> p_player))))::json $$;
grant execute on function hp_join_match(text, text, int, uuid, text, text) to anon; grant execute on function hp_leave_match(bigint, uuid) to anon; grant execute on function hp_board2(text, uuid) to anon;

-- Lobby starten (Schnatz-Jagd): wer startet, gibt mit p_az seine Kompassrichtung als Anker fuer alle vor
alter table hp_matches add column if not exists anchor real;
drop function if exists hp_start_match(bigint, uuid);
create or replace function hp_start_match(p_match bigint, p_player uuid, p_az real default null) returns json
language plpgsql security definer set search_path = public as $$
declare m hp_matches;
begin
  update hp_matches set starts_at = now() + interval '8 seconds', anchor = p_az
   where id = p_match and starts_at is null and exists (select 1 from hp_match_players where match_id = p_match and player_id = p_player) returning * into m;
  if not found then select * into m from hp_matches where id = p_match; end if;
  return json_build_object('id', m.id, 'starts_at', m.starts_at, 'anchor', m.anchor);
end $$;
grant execute on function hp_start_match(bigint, uuid, real) to anon;

-- Stand 07.12.: Lobby mit Bereit-Status (ready, seen_at, hp_ready, Host-Start) – siehe Supabase-Migration hp_lobby_ready; die Definitionen von hp_join_match, hp_start_match und hp_board2 dort sind massgeblich.
alter table hp_match_players add column if not exists ready boolean not null default false;
alter table hp_match_players add column if not exists seen_at timestamptz not null default now();
create or replace function hp_join_match(p_session text, p_game text, p_size integer, p_player uuid, p_name text, p_house text) returns json
language plpgsql security definer set search_path = public as $$
declare m hp_matches; n int;
begin
  perform pg_advisory_xact_lock(hashtext(p_session || ':' || p_game));
  delete from hp_match_players p using hp_matches x where x.id = p.match_id and x.session = p_session and x.game = p_game and x.starts_at is null
    and p.player_id <> p_player and p.seen_at < now() - interval '12 seconds';
  select x.* into m from hp_matches x join hp_match_players p on p.match_id = x.id
   where x.session = p_session and x.game = p_game and p.player_id = p_player and x.created_at > now() - interval '60 minutes' and (x.starts_at is null or x.starts_at > now() - interval '10 seconds') order by x.id desc limit 1;
  if found then
    update hp_match_players set seen_at = now() where match_id = m.id and player_id = p_player;
  else
    select x.* into m from hp_matches x where x.session = p_session and x.game = p_game and x.size = p_size and x.starts_at is null and x.created_at > now() - interval '60 minutes'
      and exists (select 1 from hp_match_players p where p.match_id = x.id)
      and (select count(*) from hp_match_players p where p.match_id = x.id) < x.size order by x.id limit 1;
    if not found then insert into hp_matches(session, game, size, seed) values (p_session, p_game, p_size, (random() * 2147483646)::int) returning * into m; end if;
    select count(*) into n from hp_match_players where match_id = m.id;
    insert into hp_match_players(match_id, player_id, name, house, team) values (m.id, p_player, left(p_name, 24), p_house, n % 2);
    if p_game <> 'schnatz' and n + 1 >= m.size then update hp_matches set starts_at = now() + interval '4 seconds' where id = m.id returning * into m; end if;
  end if;
  return json_build_object('id', m.id, 'seed', m.seed, 'size', m.size, 'starts_at', m.starts_at, 'anchor', m.anchor,
    'host', (select player_id from hp_match_players where match_id = m.id order by joined_at, player_id limit 1),
    'players', (select json_agg(json_build_object('id', player_id, 'n', name, 'h', house, 'team', team, 'r', ready) order by joined_at, player_id) from hp_match_players where match_id = m.id));
end $$;
create or replace function hp_ready(p_match bigint, p_player uuid, p_ready boolean) returns void
language sql security definer set search_path = public as $$
  update hp_match_players set ready = p_ready, seen_at = now() where match_id = p_match and player_id = p_player and exists (select 1 from hp_matches where id = p_match and starts_at is null) $$;
grant execute on function hp_ready(bigint, uuid, boolean) to anon;
create or replace function hp_start_match(p_match bigint, p_player uuid, p_az real default null) returns json
language plpgsql security definer set search_path = public as $$
declare m hp_matches;
begin
  update hp_matches set starts_at = now() + interval '8 seconds', anchor = p_az
   where id = p_match and starts_at is null
     and p_player = (select player_id from hp_match_players where match_id = p_match order by joined_at, player_id limit 1)
     and not exists (select 1 from hp_match_players where match_id = p_match and player_id <> p_player and not ready) returning * into m;
  if not found then select * into m from hp_matches where id = p_match; end if;
  return json_build_object('id', m.id, 'starts_at', m.starts_at, 'anchor', m.anchor);
end $$;
create or replace function hp_board2(p_session text, p_player uuid) returns json
language sql stable security definer set search_path = public as $$
  select (hp_board(p_session, p_player)::jsonb || jsonb_build_object('open', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'game', x.game, 'size', x.size,
    'n', (select count(*) from hp_match_players p where p.match_id = x.id), 'by', (select name from hp_match_players p where p.match_id = x.id order by joined_at, player_id limit 1))), '[]'::jsonb)
    from hp_matches x where x.session = p_session and x.starts_at is null and x.created_at > now() - interval '60 minutes'
      and exists (select 1 from hp_match_players p where p.match_id = x.id and p.player_id <> p_player and p.seen_at > now() - interval '15 seconds'))))::json $$;

-- Sprechender Hut (alt, wird nicht mehr genutzt): seit 08.12. vergibt der Hut das Haus auf dem Geraet, ohne Ausgleich und dauerhaft
create table if not exists hp_sorted (session text not null, player_id uuid not null, house text not null check (house in ('g','s','h','r')), created_at timestamptz not null default now(), primary key (session, player_id));
alter table hp_sorted enable row level security;
create or replace function hp_sort(p_session text, p_player uuid, p_s int[]) returns text
language plpgsql security definer set search_path = public as $$
declare h text;
begin
  perform pg_advisory_xact_lock(hashtext('sort:' || p_session));
  select house into h from hp_sorted where session = p_session and player_id = p_player;
  if found then return h; end if;
  with c as (select u.k, (select count(*) from hp_sorted x where x.session = p_session and x.house = u.k) n, coalesce(p_s[u.i], 0) s
             from unnest(array['g','s','h','r']) with ordinality u(k, i))
  select k into h from c where n <= (select min(n) from c) + 1 order by s desc, n, random() limit 1;
  insert into hp_sorted(session, player_id, house) values (p_session, p_player, h);
  return h;
end $$;
grant execute on function hp_sort(text, uuid, int[]) to anon;

-- Zauberduell (12.12.): der Server entscheidet jede Runde (hp_duel_claims, hp_duel_cast, hp_duel_state, hp_duel_resolve);
-- direkte Eintraege in hp_duel_hits sind nur noch fuer den Schnatz-Fang einer Schnatz-Lobby erlaubt. Definitionen: Supabase-Migration hp_duel_server_authoritative.
create table if not exists hp_duel_claims (
  match_id bigint not null, round int not null, player_id uuid not null,
  dmg int not null check (dmg between 0 and 25), t_ms bigint not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (match_id, round, player_id));
alter table hp_duel_claims enable row level security;
create or replace function hp_duel_resolve(p_match bigint) returns void
language plpgsql security definer set search_path = public as $$
declare r int; c hp_duel_claims;
begin
  perform pg_advisory_xact_lock(hashtext('duel:' || p_match));
  select count(*) into r from hp_duel_hits where match_id = p_match;
  if (select min(created_at) from hp_duel_claims where match_id = p_match and round = r) < clock_timestamp() - interval '600 milliseconds' then
    select * into c from hp_duel_claims where match_id = p_match and round = r
      order by (dmg = 0), least(greatest(t_ms, (extract(epoch from created_at) * 1000)::bigint - 1500), (extract(epoch from created_at) * 1000)::bigint), created_at limit 1;
    insert into hp_duel_hits(match_id, round, player_id, dmg) values (p_match, r, c.player_id, c.dmg) on conflict do nothing;
  end if;
end $$;
create or replace function hp_duel_state(p_match bigint) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform hp_duel_resolve(p_match);
  return json_build_object(
    'pending', exists (select 1 from hp_duel_claims c where c.match_id = p_match and c.round = (select count(*) from hp_duel_hits h where h.match_id = p_match)),
    'hits', (select coalesce(json_agg(json_build_object('round', round, 'p', player_id, 'dmg', dmg, 'at', (extract(epoch from created_at) * 1000)::bigint) order by round), '[]'::json) from hp_duel_hits where match_id = p_match));
end $$;
create or replace function hp_duel_cast(p_match bigint, p_round int, p_player uuid, p_dmg int, p_t bigint) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('duel:' || p_match));
  perform hp_duel_resolve(p_match);
  if p_dmg between 0 and 25
     and exists (select 1 from hp_matches m join hp_match_players p on p.match_id = m.id where m.id = p_match and m.game = 'duell' and m.starts_at is not null and p.player_id = p_player)
     and p_round = (select count(*) from hp_duel_hits where match_id = p_match)
     and not exists (select 1 from hp_duel_hits where match_id = p_match group by player_id having sum(dmg) >= 100) then
    insert into hp_duel_claims(match_id, round, player_id, dmg, t_ms) values (p_match, p_round, p_player, p_dmg, p_t) on conflict do nothing;
  end if;
  return hp_duel_state(p_match);
end $$;
grant execute on function hp_duel_state(bigint) to anon;
grant execute on function hp_duel_cast(bigint, int, uuid, int, bigint) to anon;
revoke execute on function hp_duel_resolve(bigint) from anon, public;
drop policy if exists hp_duel_hits_add on hp_duel_hits;
create policy hp_duel_hits_add on hp_duel_hits for insert to anon with check (
  round = 0 and dmg = 0
  and exists (select 1 from hp_match_players p join hp_matches m on m.id = p.match_id where p.match_id = hp_duel_hits.match_id and p.player_id = hp_duel_hits.player_id and m.game = 'schnatz'));
