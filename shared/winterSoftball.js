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
