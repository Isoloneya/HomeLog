-- Run once after enabling Cron, pg_net and storing homelog_url + homelog_cron in Vault.
select cron.schedule('homelog-daily','0 7 * * *',$job$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='homelog_url')||'/functions/v1/daily',
 headers:=jsonb_build_object('x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='homelog_cron')),
 body:='{}'::jsonb,timeout_milliseconds:=60000)
$job$);
select cron.schedule('homelog-cleanup','*/5 * * * *',$job$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='homelog_url')||'/functions/v1/cleanup',
 headers:=jsonb_build_object('x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='homelog_cron')),
 body:='{}'::jsonb,timeout_milliseconds:=60000)
$job$);
