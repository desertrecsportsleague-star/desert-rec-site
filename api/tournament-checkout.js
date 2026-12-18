import Stripe from "stripe";
import { winterCheckout } from "../shared/winterServer.js";
import { WINTER_KEY } from "../shared/winterSoftball.js";
import { createClient } from "@supabase/supabase-js";

import { decemberTournament, decemberTournamentPath } from "../shared/decemberTournament.js";

const EVENTS = {softball: {key:"nov7_2026_softball",name:"November 7 Softball Tournament",amount:45000},kickball:{key:"nov7_2026_kickball",name:"November 7 Kickball Tournament",amount:35000}};
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const db = createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);

export default async function handler(req,res) {
 if(req.method!=="POST") return res.status(405).json({error:"Method not allowed"});
 try {
  if(req.body?.seasonKey===WINTER_KEY)return await winterCheckout(req,res,db,stripe);
  const {sport,tournamentKey,teamName,captainName,captainEmail,captainPhone,signature,waiverAccepted,captainDutyAccepted,electronicAccepted}=req.body||{};
  const isPreview=process.env.VERCEL_ENV==="preview";
  if(isPreview&&!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_"))return res.status(503).json({error:"Preview Stripe test key is not configured."});
  const configuredEvent = tournamentKey === decemberTournament.key && sport === "softball"
    ? decemberTournament
    : !tournamentKey && Object.hasOwn(EVENTS, sport) ? EVENTS[sport] : null;
  const event = configuredEvent && {...configuredEvent, key: configuredEvent.key + (isPreview ? "_test" : "")};
  if(!event || ![teamName,captainName,captainEmail,signature].every(v=>typeof v==="string"&&v.trim()) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(captainEmail) || !waiverAccepted || !captainDutyAccepted || !electronicAccepted) return res.status(400).json({error:"Complete all required fields and waiver agreements."});
  const {data:tournament,error:tournamentError}=await db.from("tournaments").select("registration_enabled,status,entry_fee_cents,registration_deadline").eq("tournament_key",event.key).single();
  if(tournamentError) throw tournamentError;
  if(!tournament.registration_enabled || tournament.status!=="registration_open" || (tournament.registration_deadline && Date.parse(tournament.registration_deadline) <= Date.now())) return res.status(403).json({error:"Registration is not open yet."});
  if(sport==="kickball"&&!isPreview){
   const {data:registrationId,error:registrationError}=await db.rpc("register_kickball_team_pay_later",{p_team_name:teamName.trim(),p_captain_name:captainName.trim(),p_captain_email:captainEmail.trim(),p_captain_phone:captainPhone||""});
   if(registrationError)return res.status(409).json({error:registrationError.message.includes("full")?"Kickball registration is full.":registrationError.message.includes("already registered")?"This team is already registered.":"Unable to register this team. Please try again."});
   return res.status(200).json({registered:true,registrationId,paymentStatus:"unpaid",message:"Your kickball team has reserved a spot. No payment is due today. The $350 team fee will be collected later."});
  }
  const {data:registrationId,error:reserveError}=await db.rpc("reserve_tournament_team",{p_tournament_key:event.key,p_team_name:teamName.trim(),p_captain_name:captainName.trim(),p_captain_email:captainEmail.trim(),p_captain_phone:captainPhone||null});
  if(reserveError)return res.status(409).json({error:reserveError.message.includes("full")?"This tournament is full.":"Registration is not currently available."});
  const registration={id:registrationId};
  const origin=isPreview?("https://"+process.env.VERCEL_URL):"https://desertrecsportsleague.com";
  const returnUrl = origin + (configuredEvent === decemberTournament ? decemberTournamentPath + "&payment=" : "/?tournament_payment=");
  const expiration = configuredEvent === decemberTournament ? {expires_at: Math.floor(Date.now() / 1000) + 31 * 60, payment_method_types: ["card"]} : {};
  let session;
  try { session=await stripe.checkout.sessions.create({...expiration,mode:"payment",customer_email:captainEmail.trim(),line_items:[{price_data:{currency:"usd",unit_amount:tournament.entry_fee_cents,product_data:{name:event.name}},quantity:1}],success_url:returnUrl+"success",cancel_url:returnUrl+"cancelled",metadata:{paymentType:"tournament_team",registrationId:registration.id,tournamentKey:event.key,sport}}); }
  catch(checkoutError){await db.from("tournament_registrations").update({status:"cancelled"}).eq("id",registration.id);throw checkoutError;}
  const {error:sessionSaveError}=await db.from("tournament_registrations").update({stripe_checkout_session_id:session.id,stripe_session_id:session.id}).eq("id",registration.id);
  if(sessionSaveError){await stripe.checkout.sessions.expire(session.id);await db.from("tournament_registrations").update({status:"cancelled"}).eq("id",registration.id);throw sessionSaveError;}
  return res.status(200).json({url:session.url});
 } catch(err) {console.error("Tournament checkout failed",err);return res.status(500).json({error:"Unable to start checkout. Please try again."});}
}
