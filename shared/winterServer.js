import { WINTER_KEY, WINTER_PATH, winterStandings, resolveWinterGame, winterPlayoffNames } from "./winterSoftball.js";
export async function winterCheckout(req,res,db,stripe) {
 if(process.env.VERCEL_ENV==="preview" || ! /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY||"")) return res.status(503).json({error:"Live season checkout is available only on the production website."});
 const {teamName,captainName,captainEmail,captainPhone,signature,waiverAccepted,captainDutyAccepted,electronicAccepted}=req.body||{};
 if(![teamName,captainName,captainEmail,captainPhone,signature].every(v=>typeof v==="string"&&v.trim()&&v.length<=150)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(captainEmail)||waiverAccepted!==true||captainDutyAccepted!==true||electronicAccepted!==true)return res.status(400).json({error:"Complete all required fields and agreements."});
 const {data,error}=await db.rpc("reserve_winter_softball_team",{p_team_name:teamName,p_captain_name:captainName,p_captain_email:captainEmail,p_captain_phone:captainPhone,p_signature:signature});
 if(error)return res.status(409).json({error:/full|already registered|closed/.test(error.message)?error.message:"Registration is not currently available."});
 const {team_id,amount}=data[0];
 let session;
 try{
  session=await stripe.checkout.sessions.create({mode:"payment",customer_email:captainEmail.trim(),payment_method_types:["card"],expires_at:Math.floor(Date.now()/1000)+31*60,line_items:[{price_data:{currency:"usd",unit_amount:amount,product_data:{name:"Winter 2027 Coed Softball — Team Registration"}},quantity:1}],success_url:"https://desertrecsportsleague.com"+WINTER_PATH+"?payment=success&tab=waiver",cancel_url:"https://desertrecsportsleague.com"+WINTER_PATH+"?payment=cancelled",metadata:{paymentType:"winter_softball_team",teamId:team_id,seasonKey:WINTER_KEY,amount:String(amount)}},{idempotencyKey:"winter-"+team_id});
  const {error:saveError}=await db.from("teams").update({stripe_session_id:session.id}).eq("id",team_id).eq("season_key",WINTER_KEY);
  if(saveError)throw saveError;
  return res.status(200).json({url:session.url});
 }catch(error){if(session)try{await stripe.checkout.sessions.expire(session.id)}catch(e){console.error("Winter checkout expiry failed",e.message);return res.status(500).json({error:"Checkout could not be opened. Please try again after the temporary hold expires."})};await db.from("teams").update({paid_status:"Cancelled"}).eq("id",team_id).eq("season_key",WINTER_KEY).eq("paid_status","Pending");throw error;}
}
export async function winterPublic(req,res,db){
 if(req.method==="GET"){
  const {data:season,error}=await db.from("seasons").select("season_key,name,title,status,start_date,end_date,day_label,location,city,team_cap,team_price_cents,registration_enabled,registration_close_at,schedule_enabled,standings_enabled,settings").eq("season_key",WINTER_KEY).single();
  if(error)throw error;
  const [t,g,m,h,p]=await Promise.all([
   db.from("teams").select("id,team_name,paid_status").eq("season_key",WINTER_KEY).ilike("paid_status","paid").order("team_name"),
   db.from("schedule_games").select("id,week,home_team_id,away_team_id,game_date,game_time,field,status,home_score,away_score,notes").eq("season_key",WINTER_KEY).order("week").order("game_time").order("field"),
   db.from("team_standings").select("team_id,seed,wins,losses,ties,runs_for,runs_against,differential").eq("season_key",WINTER_KEY),
   db.from("teams").select("id",{count:"exact",head:true}).eq("season_key",WINTER_KEY).ilike("paid_status","pending").gt("created_at",new Date(Date.now()-45*60*1000).toISOString()),
   db.from("playoff_games").select("id,round_name,seed_home,seed_away,game_order,home_team_id,away_team_id,game_date,game_time,field,status,home_score,away_score").eq("season_key",WINTER_KEY).order("game_order")
  ]);
  if(t.error||g.error||m.error||h.error||p.error)throw t.error||g.error||m.error||h.error||p.error;
  const games=(g.data||[]).map(game=>{const {notes,...publicGame}=resolveWinterGame(game,t.data||[]);return publicGame;});
  const playoffs=(p.data||[]).map(game=>winterPlayoffNames(game,t.data||[]));
  return res.status(200).json({season,teams:t.data||[],games:season.schedule_enabled?games:[],playoffs:season.schedule_enabled?playoffs:[],standings:season.standings_enabled?winterStandings(t.data||[],games,m.data||[]):[],held:h.count||0});
 }
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 if(process.env.VERCEL_ENV==="preview")return res.status(403).json({error:"Waivers are accepted only on the production website."});
 const {registrationId,playerName,playerEmail,signature,waiverAccepted,electronicAccepted,ageConfirmed}=req.body||{};
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(registrationId||"")||![playerName,playerEmail,signature].every(v=>typeof v==="string"&&v.trim()&&v.length<=150)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(playerEmail)||waiverAccepted!==true||electronicAccepted!==true||ageConfirmed!==true)return res.status(400).json({error:"Complete your name, email, signature, age confirmation and agreements."});
 if(playerName.trim().toLowerCase()!==signature.trim().toLowerCase())return res.status(400).json({error:"Your signature must match your full legal name."});
 const {error}=await db.rpc("sign_winter_softball_waiver",{p_team:registrationId,p_name:playerName,p_email:playerEmail,p_signature:signature});
 if(error)return res.status(409).json({error:/already exists|not confirmed/.test(error.message)?error.message:"Unable to save waiver."});
 return res.status(200).json({success:true});
}
