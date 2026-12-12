-- Title:    D72 step 1: back up the tables the cleanup touches
-- Purpose:  Copies 15 tables into a new schema backup_2026_12 (copies only; changes nothing in public). Run before steps 2 and 3. No one but the owner can read the copies.
-- Origin:   S46
-- In repo:  supabase/cleanup/d72_01_backup.sql
-- Kind:     one-off
-- Verdict:  add to repo

-- Safe to run once. If the schema already exists it stops with an error: do not run it twice.
create schema backup_2026_12;
revoke all on schema backup_2026_12 from public;
create table backup_2026_12.orders as select * from public.orders;
create table backup_2026_12.order_status_log as select * from public.order_status_log;
create table backup_2026_12.escrows as select * from public.escrows;
create table backup_2026_12.bitcoin_payment_addresses as select * from public.bitcoin_payment_addresses;
create table backup_2026_12.shipping_quotes as select * from public.shipping_quotes;
create table backup_2026_12.quote_requests as select * from public.quote_requests;
create table backup_2026_12.governance_proposals as select * from public.governance_proposals;
create table backup_2026_12.governance_approvals as select * from public.governance_approvals;
create table backup_2026_12.governance_actions as select * from public.governance_actions;
create table backup_2026_12.treasury_movements as select * from public.treasury_movements;
create table backup_2026_12.logistics_providers as select * from public.logistics_providers;
create table backup_2026_12.identities as select * from public.identities;
create table backup_2026_12.reputations as select * from public.reputations;
create table backup_2026_12.sanctions_list as select * from public.sanctions_list;
create table backup_2026_12.sanctions_checks as select * from public.sanctions_checks;
revoke all on all tables in schema backup_2026_12 from public, anon, authenticated;

-- Result: live count against backup count. Every row must show same = true.
select t, live, backup, live = backup as same from (
select 'orders' as t, (select count(*) from public.orders) as live, (select count(*) from backup_2026_12.orders) as backup
union all
select 'order_status_log' as t, (select count(*) from public.order_status_log) as live, (select count(*) from backup_2026_12.order_status_log) as backup
union all
select 'escrows' as t, (select count(*) from public.escrows) as live, (select count(*) from backup_2026_12.escrows) as backup
union all
select 'bitcoin_payment_addresses' as t, (select count(*) from public.bitcoin_payment_addresses) as live, (select count(*) from backup_2026_12.bitcoin_payment_addresses) as backup
union all
select 'shipping_quotes' as t, (select count(*) from public.shipping_quotes) as live, (select count(*) from backup_2026_12.shipping_quotes) as backup
union all
select 'quote_requests' as t, (select count(*) from public.quote_requests) as live, (select count(*) from backup_2026_12.quote_requests) as backup
union all
select 'governance_proposals' as t, (select count(*) from public.governance_proposals) as live, (select count(*) from backup_2026_12.governance_proposals) as backup
union all
select 'governance_approvals' as t, (select count(*) from public.governance_approvals) as live, (select count(*) from backup_2026_12.governance_approvals) as backup
union all
select 'governance_actions' as t, (select count(*) from public.governance_actions) as live, (select count(*) from backup_2026_12.governance_actions) as backup
union all
select 'treasury_movements' as t, (select count(*) from public.treasury_movements) as live, (select count(*) from backup_2026_12.treasury_movements) as backup
union all
select 'logistics_providers' as t, (select count(*) from public.logistics_providers) as live, (select count(*) from backup_2026_12.logistics_providers) as backup
union all
select 'identities' as t, (select count(*) from public.identities) as live, (select count(*) from backup_2026_12.identities) as backup
union all
select 'reputations' as t, (select count(*) from public.reputations) as live, (select count(*) from backup_2026_12.reputations) as backup
union all
select 'sanctions_list' as t, (select count(*) from public.sanctions_list) as live, (select count(*) from backup_2026_12.sanctions_list) as backup
union all
select 'sanctions_checks' as t, (select count(*) from public.sanctions_checks) as live, (select count(*) from backup_2026_12.sanctions_checks) as backup
) x order by t;
