create or replace function public.claim_workspace_checkout(p_org_id uuid)
returns table (state text, claim_token uuid, stripe_customer_id text, stripe_checkout_session_id text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_billing public.organization_billing%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('workspace-checkout:' || p_org_id::text, 0));
  select * into v_billing from public.organization_billing where org_id = p_org_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Organization billing record not found'; end if;
  if v_billing.stripe_subscription_id is not null and v_billing.status in ('active', 'past_due') then
    raise exception using errcode = '23514', message = 'Workspace already has a paid subscription';
  end if;
  if v_billing.stripe_checkout_session_id is not null then
    return query select 'existing', null::uuid, v_billing.stripe_customer_id, v_billing.stripe_checkout_session_id;
    return;
  end if;
  if v_billing.checkout_claim_token is not null then
    if v_billing.checkout_claimed_at < timezone('utc', now()) - interval '5 minutes' then
      update public.organization_billing set checkout_claimed_at = timezone('utc', now()) where org_id = p_org_id;
      return query select 'claimed', v_billing.checkout_claim_token, v_billing.stripe_customer_id, null::text;
    else
      return query select 'pending', null::uuid, v_billing.stripe_customer_id, null::text;
    end if;
    return;
  end if;
  update public.organization_billing as billing
  set checkout_claim_token = gen_random_uuid(), checkout_claimed_at = timezone('utc', now())
  where billing.org_id = p_org_id
  returning billing.checkout_claim_token, billing.stripe_customer_id into claim_token, stripe_customer_id;
  state := 'claimed';
  stripe_checkout_session_id := null;
  return next;
end;
$$;
