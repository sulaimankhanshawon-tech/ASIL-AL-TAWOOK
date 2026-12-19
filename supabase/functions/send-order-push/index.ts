import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-secret",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  const expectedSecret = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!expectedSecret || req.headers.get("x-push-secret") !== expectedSecret) {
    return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "mailto:restaurant@example.com";
  if (!supabaseUrl || !serviceRoleKey || !vapidPublic || !vapidPrivate) {
    return new Response("Push service secrets are not configured", { status: 500, headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const row = body.record || body;
    if (!row?.audience || !row?.order_id) return new Response("Missing notification record", { status: 400, headers: corsHeaders });

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    let query = supabase.from("restaurant_push_subscriptions")
      .select("id,endpoint,p256dh,auth").eq("audience", row.audience);
    if (row.audience === "customer") query = query.eq("order_id", row.order_id);
    const { data: subscriptions, error } = await query;
    if (error) throw error;

    const title = row.title_en || "ASIL AL TAWOOK";
    const payload = JSON.stringify({
      title,
      body: row.body_en || "You have a new order update.",
      tag: row.id || row.event_key || "asil-order-update",
      url: row.audience === "customer" ? "/track-order" : "/admin/notifications",
    });

    let sent = 0;
    let removed = 0;
    for (const item of subscriptions || []) {
      const subscription = {
        endpoint: item.endpoint,
        keys: { p256dh: item.p256dh, auth: item.auth },
      };
      try {
        await webpush.sendNotification(subscription, payload, { TTL: 120 });
        sent++;
      } catch (pushError) {
        const statusCode = (pushError as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await supabase.from("restaurant_push_subscriptions").delete().eq("id", item.id);
          removed++;
        } else {
          console.error("Push delivery failed", statusCode || pushError);
        }
      }
    }
    return new Response(JSON.stringify({ ok: true, sent, removed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error(error);
    return new Response("Push delivery failed", { status: 500, headers: corsHeaders });
  }
});
