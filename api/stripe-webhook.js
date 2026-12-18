import Stripe from "stripe";
import { WINTER_KEY } from "../shared/winterSoftball.js";
import { createClient } from "@supabase/supabase-js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const supabaseAdmin = createClient(
process.env.SUPABASE_URL,
process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function readRawBody(req) {
const chunks = [];
for await (const chunk of req) {
chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
}
return Buffer.concat(chunks);
}

async function markPaymentPaid(session) {
const metadata = session.metadata || {};
const paymentType = metadata.paymentType || "";
const paidAt = new Date().toISOString();

const updatePayload = {
paid_status: "Paid",
stripe_session_id: session.id,
paid_at: paidAt,
};

if (session.payment_intent) {
updatePayload.stripe_payment_intent = session.payment_intent;
}

if (paymentType === "winter_softball_team") {
 if(!metadata.teamId || metadata.seasonKey!==WINTER_KEY || session.currency!=="usd" || session.amount_total!==Number(metadata.amount))throw new Error("Invalid winter payment metadata.");
 const {data:team,error:lookupError}=await supabaseAdmin.from("teams").select("id,stripe_session_id,paid_status").eq("id",metadata.teamId).eq("season_key",WINTER_KEY).single();
 if(lookupError||!team||team.stripe_session_id!==session.id)throw new Error("Winter Stripe session mismatch.");
 if(String(team.paid_status).toLowerCase()==="paid")return;
 const {error}=await supabaseAdmin.from("teams").update(updatePayload).eq("id",team.id).eq("season_key",WINTER_KEY).eq("stripe_session_id",session.id);
 if(error)throw error;
 return;
}

if (paymentType === "tournament_team") {
 if (!metadata.registrationId) throw new Error("Missing tournament registration ID.");
 const {data:registration,error:lookupError}=await supabaseAdmin.from("tournament_registrations").select("id,stripe_checkout_session_id,payment_status").eq("id",metadata.registrationId).single();
 if(lookupError||!registration)throw new Error("Tournament registration not found.");
 if(registration.stripe_checkout_session_id!==session.id)throw new Error("Tournament Stripe session mismatch.");
 if(registration.payment_status==="paid")return;
 const { error } = await supabaseAdmin.from("tournament_registrations").update({
  payment_status: "paid", status: "confirmed", stripe_checkout_session_id: session.id,
  stripe_session_id: session.id, stripe_payment_intent: session.payment_intent || null, paid_at: paidAt
 }).eq("id", metadata.registrationId);
 if (error) throw error;
 return;
}

if (paymentType === "kickball_captain") {
if (!metadata.teamId) throw new Error("Missing teamId for kickball captain payment.");

const { error } = await supabaseAdmin
.from("teams")
.update(updatePayload)
.eq("id", metadata.teamId);

if (error) throw error;
return;
}

if (paymentType === "kickball_roster_player") {
if (!metadata.teamPlayerId) throw new Error("Missing teamPlayerId for roster player payment.");

const { error } = await supabaseAdmin
.from("team_players")
.update(updatePayload)
.eq("id", metadata.teamPlayerId);

if (error) throw error;
return;
}

if (paymentType === "kickball_free_agent" || paymentType === "softball_free_agent") {
if (!metadata.freeAgentId) throw new Error("Missing freeAgentId for free agent payment.");

const { error } = await supabaseAdmin
.from("free_agents")
.update(updatePayload)
.eq("id", metadata.freeAgentId);

if (error) throw error;
return;
}

if (paymentType === "team_registration" || metadata.teamId) {
const { error } = await supabaseAdmin
.from("teams")
.update(updatePayload)
.eq("id", metadata.teamId);

if (error) throw error;
}
}

export default async function handler(req, res) {
if (req.method !== "POST") {
return res.status(405).send("Method not allowed");
}

const signature = req.headers["stripe-signature"];

let event;

try {
const rawBody = await readRawBody(req);
event = stripe.webhooks.constructEvent(
rawBody,
signature,
process.env.STRIPE_WEBHOOK_SECRET
);
} catch (error) {
console.error("Webhook signature verification failed:", error.message);
return res.status(400).send(`Webhook Error: ${error.message}`);
}

try {
if (event.type === "checkout.session.completed" && event.data.object.payment_status === "paid") {
await markPaymentPaid(event.data.object);
}

return res.status(200).json({ received: true });
} catch (error) {
console.error("Webhook processing error:", error);
return res.status(500).json({ error: error.message });
}

}
