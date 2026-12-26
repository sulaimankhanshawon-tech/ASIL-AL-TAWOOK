-- Staff push subscription management is administrator-only.
revoke execute on function public.save_staff_push_subscription(text,text,text) from anon;
revoke execute on function public.remove_staff_push_subscription(text) from anon;
