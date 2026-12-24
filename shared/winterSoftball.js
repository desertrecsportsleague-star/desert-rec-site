export const WINTER_KEY = "softball_winter_2027";
export const WINTER_PATH = "/winter-softball";
export const isPaid = t => String(t.paid_status || "").toLowerCase() === "paid";
export function winterStandings(teams,games,overrides=[]) {
 const entries=teams.filter(isPaid).map(t=>({team_id:t.id,team_name:t.team_name,wins:0,losses:0,ties:0,runs_for:0,runs_against:0,differential:0,seed:null}));
 const map=new Map(entries.map(t=>[t.team_id,t]));
 const completed=games.filter(g=>String(g.status).toLowerCase()==="final" && g.home_score!=null && g.away_score!=null && map.has(g.home_team_id)&&map.has(g.away_team_id));
 function tally(h,a,hs,as){h.runs_for+=hs;h.runs_against+=as;a.runs_for+=as;a.runs_against+=hs;if(hs>as){h.wins++;a.losses++}else if(as>hs){a.wins++;h.losses++}else{h.ties++;a.ties++}}
 for(const g of completed)tally(map.get(g.home_team_id),map.get(g.away_team_id),Number(g.home_score),Number(g.away_score));
 for(const t of entries){t.differential=t.runs_for-t.runs_against;const m=overrides.find(x=>x.team_id===t.team_id);if(m)for(const k of ["wins","losses","ties","runs_for","runs_against","differential","seed"])if(m[k]!=null)t[k]=Number(m[k]);}
 const groups=new Map();for(const t of entries){const k=t.wins+":"+t.losses+":"+t.ties;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t);}
 const head=new Map();for(const group of groups.values()){const ids=new Set(group.map(t=>t.team_id));for(const id of ids)head.set(id,{wins:0,losses:0,ties:0,runs_for:0,runs_against:0});for(const g of completed)if(ids.has(g.home_team_id)&&ids.has(g.away_team_id))tally(head.get(g.home_team_id),head.get(g.away_team_id),Number(g.home_score),Number(g.away_score));}
 entries.sort((a,b)=>b.wins-a.wins||a.losses-b.losses||b.ties-a.ties||head.get(b.team_id).wins-head.get(a.team_id).wins||((head.get(b.team_id).runs_for-head.get(b.team_id).runs_against)-(head.get(a.team_id).runs_for-head.get(a.team_id).runs_against))||b.differential-a.differential||b.runs_for-a.runs_for||a.team_name.localeCompare(b.team_name));
 const used=new Set(entries.filter(t=>t.seed!=null).map(t=>t.seed));let n=1;for(const t of entries)if(t.seed==null){while(used.has(n))n++;t.seed=n;used.add(n);}
 return entries.sort((a,b)=>a.seed-b.seed);
}

/** Approved fixtures may precede registration. Names are schedule metadata, never payment evidence. */
const winterName = name => String(name || "").trim().replace(/\s+/g," ").toLowerCase();
export function winterFixtureNames(notes) {
 try {
  const x=JSON.parse(notes||"null")?.winter_fixture;
  if(typeof x?.home==="string"&&typeof x?.away==="string"&&x.home.trim()&&x.away.trim())return x;
 }catch{}
 return null;
}
export function resolveWinterGame(game,teams) {
 const paid=teams.filter(isPaid), fixture=winterFixtureNames(game.notes);
 function side(id,name) {
  const linked=paid.find(t=>t.id===id);
  const matches=name?paid.filter(t=>winterName(t.team_name)===winterName(name)):[];
  const team=linked||(matches.length===1?matches[0]:null);
  return {id:team?.id||null,name:team?.team_name||name||null};
 }
 const home=side(game.home_team_id,fixture?.home),away=side(game.away_team_id,fixture?.away);
 return {...game,home_team_id:home.id,away_team_id:away.id,home_name:home.name,away_name:away.name};
}
const playoffSlots={
 "Quarterfinal 1":["#3","#6"],"Quarterfinal 2":["#4","#5"],
 "Semifinal 1":["#2","Winner QF 1 (3/6)"],"Semifinal 2":["#1","Winner QF 2 (4/5)"],
 "Seventh Place":["#7","#8"],"Fifth Place":["Loser QF 1","Loser QF 2"],
 "Championship":["Winner SF 1","Winner SF 2"],"Third Place":["Loser SF 1","Loser SF 2"]
};
export function winterPlayoffNames(game,teams) {
 const fallback=playoffSlots[game.round_name]||[game.seed_home?"#"+game.seed_home:"TBD",game.seed_away?"#"+game.seed_away:"TBD"];
 const names=Object.fromEntries(teams.filter(isPaid).map(t=>[t.id,t.team_name]));
 return {...game,week:8,home_name:names[game.home_team_id]||fallback[0],away_name:names[game.away_team_id]||fallback[1]};
}
