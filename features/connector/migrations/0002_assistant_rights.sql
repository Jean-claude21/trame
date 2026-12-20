-- Rights app by app for an assistant (spec 016, C8): an app missing here falls back to `access`.
alter table oauth_grants add column rights jsonb not null default '{}';
