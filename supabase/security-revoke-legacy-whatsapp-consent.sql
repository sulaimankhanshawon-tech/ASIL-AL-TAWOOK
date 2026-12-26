-- Security hardening: the checkout RPC place_restaurant_order is the only supported
-- path for recording WhatsApp marketing consent. No UI calls the legacy arbitrary-phone
-- preference RPC, so revoke direct execution to prevent third parties toggling consent
-- for numbers they do not control.
revoke all on function public.set_customer_whatsapp_marketing_preference(text, boolean)
from public, anon, authenticated;
