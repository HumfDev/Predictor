import { useState, useMemo, useCallback } from "react";

const OUTCOME_TIERS = {
  "David Montgomery":4,"Alvin Kamara":4,"De'Von Achane":4,"Kareem Hunt":4,
  "James Conner":4,"Tony Pollard":4,"Chase Brown":4,"Kyren Williams":4,"Aaron Jones":4,
  "Saquon Barkley":4,"Bijan Robinson":4, "Jonathan Taylor":4, "De'Von Achane":4, "Breece Hall":4,
  "CJ Spiller":3, "Jahmyr Gibbs":4, "DeMarco Murray":4, "Leonard Fournette":4, "Christian McCaffrey":4,
  "Chris Carson":3,"Rhamondre Stevenson":3, "Lamar Miller":3, "Kenneth Walker":3,
  "Isiah Pacheco":2,"Jerome Ford":2,"Kenneth Gainwell":2,"Marlon Mack":2,
  "Jamaal Williams":2,"Chuba Hubbard":2,"Bucky Irving":2,"Nyheim Hines":2,
  "Damien Harris":2,"Devin Singletary":2,
  "Rashaad Penny":0, "Sony Michel":0,
};
const CAT = { prod:"#34d399", body:"#c084fc", speed:"#f59e0b" };

// Defaults: 0/null → score 50 (neutral); receivingPct → 15
const MISSING = 50;
const DEFAULT_REC_PCT = 15;

// ── scoring functions ────────────────────────────────────────────────────────
function bodyScore(w,h,bmi){

  const bmiScore = bmiTier(bmi);
  const heightScore = heightTier(h);
  const weightScore = weightTier(w);

  return Math.round(
      bmiScore * 0.6 +
      heightScore * 0.2 +
      weightScore * 0.2
  );
}
function bmiTier(bmi){

  if(bmi==null || bmi<=0) return 60;

  // ORANGE
  if(bmi >= 31.3) return 85;

  if (bmi <= 28.9) return 70;

  // YELLOW
  if(bmi >= 29.0 && bmi < 29.3) return 90;

  // BLUE
  if(bmi > 30.3 && bmi < 31.3) return 95;

  // GREEN
  if(bmi >= 29.3 && bmi <= 30.3) return 100;

  return 80;
}
function heightTier(h){

  if(h==null || h<=0) return 60;

  // LOWER ORANGE (very short)
  if(h < 69) return 60;

  // LOWER YELLOW
  if(h >= 69 && h < 70) return 90;

  // BLUE
  if(h >= 70 && h < 70.5) return 95;

  // GREEN
  if(h >= 70.5 && h <= 73.875) return 100;

  // UPPER YELLOW (tall but acceptable)
  if(h > 73.875) return 90;

  return 80;
}
function weightTier(w){

  if(w==null || w<=0) return 70;

  // LOWER ORANGE (too light)
  if(w < 194) return 60;

  // UPPER ORANGE (too heavy)
  if(w >= 230) return 80;

  // YELLOW
  if(w > 205 && w < 211) return 90;

  // BLUE
  if(w > 222 && w < 230) return 95;

  // GREEN
  if((w >= 211 && w <= 222) || (w >= 194 && w <= 205)) return 100;

  return 80;
}
function speedScore(ss){

  // diminishing returns above ~109
  if(ss >= 120) return 100;
  if(ss >= 115) return 95;
  if(ss >= 109) return 90;

  if(ss >= 102) return 80;
  if(ss >= 97) return 70;
  if(ss >= 89) return 60;

  return 40;
}
function starsBonus(s){ return ({0:0.93,1:0.96,2:0.98,3:1.0,4:1.01,5:1.03})[s]??1.0; }

function bodyProdDiscount(bmi,h){
  if(bmi==null||bmi<=0) return 1.0;
  const b = bmi; const ht = h ?? 70.5;
  let d=1.0;
  if(b<27) d*=0.70; else if(b<27.5) d*=0.78; else if(b<28) d*=0.86; else if(b<28.5) d*=0.93;
  if(ht>73.5) d*=0.80; else if(ht>73) d*=0.87;
  return d;
}
function scoreMs(ms){
  if(!ms || ms.length===0) return MISSING;

  // milestone order: 800,1000,1200,1400,1600
  // larger seasons weighted more
  const weights = [0.5,0.75,1.1,1.6,2.3];

  let score = 0;
  let maxScore = 0;

  for(let i=0;i<weights.length;i++){
    const yr = ms[i];
    const w = weights[i];

    // maximum possible score if achieved year 1
    maxScore += (10-1)*w;

    if(yr===-1) continue; // never reached → no points

    const breakout = Math.max(0,10-yr);
    score += breakout*w;
  }

  // normalize to 0-100 scale
  return (score/maxScore)*100;
}
function lateBreakoutPenalty(ms){

  if(!ms || ms.length===0) return 1;

  // ignore -1 milestones
  const valid = ms.filter(v => v > 0);

  if(valid.length === 0) return 1;

  const avgYear = valid.reduce((a,b)=>a+b,0) / valid.length;

  // strong punishment for year 4+
  if(avgYear >= 4) return 0.8;

  if(avgYear >= 3.5) return 0.97;

  if(avgYear >= 3) return 0.99;

  return 1;
}
function scoreRec(pct){ const v = (pct==null||pct<=0) ? DEFAULT_REC_PCT : pct; 
  if(v>=25) return 100; 
  if(v>=16) return 90; 
  if(v>=10) return 80; 
  return 50; 
}
function scoreYpg(y){ 
  if(y==null||y<=0) return MISSING; 
  if(y>=120) return 100; 
  if(y>=90) return 90; 
  if(y>=70) return 80; 
  if(y>=50) return 60; 
  return 50; 
}
// Schedule difficulty: 0-100 scale, 70 = average (neutral)
function scoreScheduleDifficulty(s){ const v = (s==null||s<0) ? 70 : s; return Math.min(100,Math.max(0,v)); }
// Yards per carry: 0-100 scale, 70 = average
function scoreYpc(y){ const v = (y==null||y<0) ? 70 : y; return Math.min(100,Math.max(0,v)); }
// Dominator rating: 0-100 scale, 70 = average
function scoreDominator(d){ const v = (d==null||d<0) ? 70 : d; return Math.min(100,Math.max(0,v)); }

// No nulls; 0 stays 0 (scoring treats 0 as missing → 50; rec→15)
function normalizePlayer(pl) {
  const prod = pl.production ?? {};
  return {
    ...pl,
    stars: pl.stars ?? 0,
    weight: pl.weight ?? 0,
    height: pl.height ?? 0,
    bmi: pl.bmi ?? 0,
    speedScore: pl.speedScore ?? 0,
    production: {
      receivingPct: prod.receivingPct ?? 0,
      milestones: prod.milestones ?? [-1,-1,-1,-1,-1],
      yardsPerGameT25: prod.yardsPerGameT25 ?? 0,
      idsPerGame: prod.idsPerGame ?? 0,
      gamesVsT25: prod.gamesVsT25 ?? 0,
      scheduleDifficulty: prod.scheduleDifficulty ?? 70,
      yardsPerCarry: prod.yardsPerCarry ?? 70,
      dominatorRating: prod.dominatorRating ?? 70,
    },
  };
}
function productionWeights(weight){

  if(weight <= 212){
    // receiving archetype
    return {
      ms:0.08,
      ypg:0.42,
      rec:0.34,
      schedDiff:0.05,
      ypc:0.06,
      dominator:0.05
    };
  }

  // power/workhorse archetype
  return {
    ms:0.16,
    ypg:0.50,
    rec:0.17,
    schedDiff:0.05,
    ypc:0.06,
    dominator:0.06
  };
}

function buildScores(pl){

  const np = normalizePlayer(pl);
  const prod = np.production;

  const w = productionWeights(np.weight);

  // PURE PRODUCTION SCORE
  const rp =
    scoreMs(prod.milestones) * w.ms +
    scoreYpg(prod.yardsPerGameT25) * w.ypg +
    scoreRec(prod.receivingPct) * w.rec +
    scoreScheduleDifficulty(prod.scheduleDifficulty) * w.schedDiff +
    scoreYpc(prod.yardsPerCarry) * w.ypc +
    scoreDominator(prod.dominatorRating) * w.dominator;

  const breakoutPenalty = lateBreakoutPenalty(prod.milestones);

  // SAMPLE CONFIDENCE ONLY
  const conf = gameSampleMultiplier(prod.gamesVsT25);

  // RECRUITING ADJUSTMENT
  const sb = starsBonus(np.stars);

  // FINAL PRODUCTION (NO BODY INFLUENCE)
  const adjProd = rp * conf * sb * breakoutPenalty;

  // BODY COMPONENT
  const body = bodyScore(np.weight,np.height,np.bmi);
  const bmiScore = bmiTier(np.bmi);
  const heightScore = heightTier(np.height);
  const weightScore = weightTier(np.weight);

  // SPEED COMPONENT
  const speed = speedScore(np.speedScore);

  // FINAL RAW SCORE (NO DOUBLE COUNTING)
  const _raw =
      adjProd * 0.7 +
      body    * 0.2 +
      speed   * 0.1;

  return {
    ...np,
    scores:{
      adjProd:Math.round(adjProd),
      body,
      speed,

      bmi:bmiScore,
      height:heightScore,
      weight:weightScore,

      _raw,
      _rp:Math.round(rp),
      _conf:conf
    }
  };
}
function getTier(s){
  if(s>=72) return {label:"Elite",color:"#22c55e",bg:"#052e16"};
  if(s>=58) return {label:"Strong",color:"#60a5fa",bg:"#0c1a2e"};
  if(s>=44) return {label:"Solid",color:"#facc15",bg:"#1c1a04"};
  if(s>=30) return {label:"Fringe",color:"#f97316",bg:"#1c0a04"};
  return {label:"Weak",color:"#ef4444",bg:"#1c0404"};
}
function getOutcomeBg(name){
  const t=OUTCOME_TIERS[name];
  if(t===4) return {bg:"#062412",border:"#22c55e",text:"#22c55e",label:"T1"};
  if(t===3) return {bg:"#060f20",border:"#60a5fa",text:"#60a5fa",label:"T2"};
  if(t===2) return {bg:"#181600",border:"#b8960a",text:"#facc15",label:"T3"};
  if(t===0) return {bg:"#1c0404",border:"#ef4444",text:"#ef4444",label:"BUST"};
  return null;
}

function gameSampleMultiplier(g){

  const v = g ?? 0;

  if(v==0) return 0.3;
  if(v<=2) return 0.4;
  if(v<4) return 0.5;
  if(v<=5) return 0.7;
  if(v<=9) return 1;
  if(v<=15) return 1.05;

  return 1.06;
}

// ── ALL PLAYERS ──────────────────────────────────────────────────────────────
const RAW_PLAYERS = [
  // 2010 class
  {name:"CJ Spiller",year:2010,college:"Clemson",stars:5,weight:194,height:71,bmi:27.1,speedScore:116.7,production:{receivingPct:15,milestones:[1,4,4,-1,-1],yardsPerGameT25:106.91,idsPerGame:0.91,gamesVsT25:11,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  
  // 2011 class
  {name:"DeMarco Murray",year:2011,college:"Oklahoma",stars:5,weight:220,height:73,bmi:29,speedScore:120.6,production:{receivingPct:15,milestones:[2,2,4,-1,-1],yardsPerGameT25:100.41,idsPerGame:0.59,gamesVsT25:17,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  
  // 2012 class
  {name:"Lamar Miller",year:2012,college:"Miami",stars:4,weight:221,height:70,bmi:31.7,speedScore:124.6,production:{receivingPct:15,milestones:[2,2,2,-1,-1],yardsPerGameT25:129.2,idsPerGame:0.8,gamesVsT25:5,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},

  // 2013 class
  {name:"Knile Davis",year:2013,college:"Arkansas",stars:4,weight:227,height:71,bmi:31.7,speedScore:124.5,production:{receivingPct:15,milestones:[2,2,2,-1,-1],yardsPerGameT25:80,idsPerGame:0.58,gamesVsT25:12,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},

  // 2017 class
  {name:"Chris Carson",year:2017,college:"Oklahoma St.",stars:3,weight:222,height:71,bmi:31,speedScore:100.9,production:{receivingPct:21.7,milestones:[-1,-1,-1,-1,-1],yardsPerGameT25:51.57,idsPerGame:0.29,gamesVsT25:7,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Aaron Jones",year:2017,college:"UTEP",stars:3,weight:208,height:70,bmi:29.8,speedScore:89,production:{receivingPct:13.6,milestones:[1,2,2,2,2],yardsPerGameT25:99.25,idsPerGame:0.75,gamesVsT25:4,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Marlon Mack",year:2017,college:"USF",stars:3,weight:210,height:71,bmi:29.3,speedScore:102.4,production:{receivingPct:12.1,milestones:[1,1,1,2,-1],yardsPerGameT25:108.5,idsPerGame:1.0,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Jamaal Williams",year:2017,college:"BYU",stars:3,weight:224,height:72,bmi:30.4,speedScore:100.9,production:{receivingPct:12.7,milestones:[1,1,2,4,-1],yardsPerGameT25:99.8,idsPerGame:0.4,gamesVsT25:5,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Tarik Cohen",year:2017,college:"NC A&T",stars:0,weight:181,height:66,bmi:29.2,speedScore:94.8,production:{receivingPct:14.4,milestones:[1,1,1,2,3],yardsPerGameT25:0,idsPerGame:0,gamesVsT25:0,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"James Conner",year:2017,college:"Pitt",stars:0,weight:233,height:73,bmi:29.8,speedScore:99.7,production:{receivingPct:10,milestones:[1,1,2,2,2],yardsPerGameT25:113.83,idsPerGame:1.67,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Kareem Hunt",year:2017,college:"Toledo",stars:3,weight:216,height:71,bmi:30.1,speedScore:94.8,production:{receivingPct:10.1,milestones:[1,2,2,2,2],yardsPerGameT25:124.2,idsPerGame:1.2,gamesVsT25:5,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Alvin Kamara",year:2017,college:"Tennessee",stars:3,weight:215,height:70,bmi:30.8,speedScore:99.5,production:{receivingPct:34.5,milestones:[1,1,-1,-1,-1],yardsPerGameT25:78.875,idsPerGame:0.625,gamesVsT25:8,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Leonard Fournette",year:2017,college:"LSU",stars:5,weight:228,height:72,bmi:30.9,speedScore:110.2,production:{receivingPct:12.1,milestones:[1,1,2,2,2],yardsPerGameT25:125.3,idsPerGame:1.15,gamesVsT25:13,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Christian McCaffrey",year:2017,college:"Stanford",stars:4,weight:210,height:71,bmi:29.3,speedScore:104.3,production:{receivingPct:23.5,milestones:[2,2,2,2,2],yardsPerGameT25:125.64,idsPerGame:0.55,gamesVsT25:11,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},

  // 2018 class
  {name:"Saquon Barkley",year:2018,college:"Penn State",stars:4,weight:233,height:72,bmi:31.6,speedScore:124.3,production:{receivingPct:23.7,milestones:[1,1,1,2,2],yardsPerGameT25:136.58,idsPerGame:1.08,gamesVsT25:12,scheduleDifficulty:31.6,yardsPerCarry:5.7,dominatorRating:37.1}},
  {name:"Nyheim Hines",year:2018,college:"NC State",stars:4,weight:198,height:68,bmi:30.1,speedScore:107.6,production:{receivingPct:40,milestones:[3,3,3,-1,-1],yardsPerGameT25:59.3,idsPerGame:0.2,gamesVsT25:10,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Rashaad Penny",year:2018,college:"San Diego State",stars:3,weight:220,height:71,bmi:30.7,speedScore:111.2,production:{receivingPct:11.6,milestones:[3,3,3,4,4],yardsPerGameT25:206,idsPerGame:1,gamesVsT25:1,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Sony Michel",year:2018,college:"Georgia",stars:5,weight:215,height:71,bmi:30,speedScore:101.2,production:{receivingPct:14.6,milestones:[2,2,2,2,-1],yardsPerGameT25:73.8,idsPerGame:0.53,gamesVsT25:15,scheduleDifficulty:31.9,yardsPerCarry:6.12,dominatorRating:28.8}},

  // 2019 class
  {name:"David Montgomery",year:2019,college:"Iowa State",stars:3,weight:230,height:71,bmi:32.3,speedScore:100.1,production:{receivingPct:16.6,milestones:[1,2,2,3,-1],yardsPerGameT25:100.92,idsPerGame:0.75,gamesVsT25:12,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Devin Singletary",year:2019,college:"FAU",stars:3,weight:203,height:67,bmi:31.8,speedScore:86.1,production:{receivingPct:8.5,milestones:[1,1,2,2,2],yardsPerGameT25:68.5,idsPerGame:1.0,gamesVsT25:4,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Tony Pollard",year:2019,college:"Memphis",stars:2,weight:209,height:72,bmi:28.3,speedScore:100.1,production:{receivingPct:57.9,milestones:[3,-1,-1,-1,-1],yardsPerGameT25:51.857,idsPerGame:0.5714,gamesVsT25:7,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Damien Harris",year:2019,college:"Alabama",stars:5,weight:213,height:71,bmi:29.7,speedScore:97.7,production:{receivingPct:11.7,milestones:[2,2,-1,-1,-1],yardsPerGameT25:64.125,idsPerGame:0.33,gamesVsT25:24,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},

  // 2020 class
  {name:"Zach Moss",year:2020,college:"Utah",stars:4,weight:215,height:70,bmi:30.8,speedScore:92,production:{receivingPct:14.4,milestones:[2,2,2,2,4],yardsPerGameT25:99.78,idsPerGame:0.89,gamesVsT25:9,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Jonathan Taylor",year:2020,college:"Wisconsin",stars:3,weight:226,height:70,bmi:32.4,speedScore:121.7,production:{receivingPct:15,milestones:[1,1,1,1,1],yardsPerGameT25:144.25,idsPerGame:0.58,gamesVsT25:12,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},

  // 2021 class
  {name:"Chuba Hubbard",year:2021,college:"Oklahoma State",stars:4,weight:210,height:73,bmi:27.7,speedScore:116.2,production:{receivingPct:12.2,milestones:[1,2,2,2,2],yardsPerGameT25:135.92,idsPerGame:1.08,gamesVsT25:12,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Rhamondre Stevenson",year:2021,college:"Oklahoma",stars:0,weight:227,height:72,bmi:30.8,speedScore:98.8,production:{receivingPct:20.2,milestones:[2,-1,-1,-1,-1],yardsPerGameT25:104.43,idsPerGame:0.29,gamesVsT25:7,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Kenneth Gainwell",year:2021,college:"Memphis",stars:3,weight:200,height:69,bmi:29.5,speedScore:104.8,production:{receivingPct:30,milestones:[2,2,2,2,2],yardsPerGameT25:102.25,idsPerGame:0.5,gamesVsT25:4,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},

  // 2022 class
  {name:"Breece Hall",year:2022,college:"Iowa State",stars:4,weight:217,height:71,bmi:30.3,speedScore:116.9,production:{receivingPct:15,milestones:[1,2,2,2,-1],yardsPerGameT25:108.58,idsPerGame:0.58,gamesVsT25:12,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Dameon Pierce",year:2022,college:"Texas A&M",stars:3,weight:210,height:71,bmi:30.1,speedScore:100.1,production:{receivingPct:15,milestones:[2,2,2,2,2],yardsPerGameT25:100.1,idsPerGame:1.0,gamesVsT25:12,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Kenneth Walker",year:2022,college:"Michigan State",stars:2,weight:211,height:69,bmi:31.2,speedScore:114.7,production:{receivingPct:15,milestones:[3,3,3,3,3],yardsPerGameT25:88.5,idsPerGame:0.33,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Pierre Strong",year:2022,college:"SDSU",stars:3,weight:207,height:71,bmi:28.9,speedScore:113.5,production:{receivingPct:15,milestones:[1,1,4,4,4],yardsPerGameT25:0,idsPerGame:0,gamesVsT25:0,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Isiah Pacheco",year:2022,college:"Rutgers",stars:3,weight:216,height:70,bmi:31,speedScore:118.5,production:{receivingPct:9.3,milestones:[2,-1,-1,-1,-1],yardsPerGameT25:61.75,idsPerGame:0.17,gamesVsT25:12,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Kyren Williams",year:2022,college:"Notre Dame",stars:3,weight:202,height:69,bmi:29.8,speedScore:86.4,production:{receivingPct:23.9,milestones:[2,2,2,2,-1],yardsPerGameT25:89.67,idsPerGame:1.33,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Jerome Ford",year:2022,college:"Cincinnati",stars:4,weight:210,height:70,bmi:30.1,speedScore:106.1,production:{receivingPct:22.2,milestones:[1,4,4,4,-1],yardsPerGameT25:73.57,idsPerGame:0.71,gamesVsT25:7,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Tyler Allgeier",year:2022,college:"BYU",stars:2,weight:225,height:70,bmi:32.3,speedScore:100.5,production:{receivingPct:13.1,milestones:[3,3,3,4,4],yardsPerGameT25:106.5,idsPerGame:1.0,gamesVsT25:4,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Brian Robinson Jr.",year:2022,college:"Alabama",stars:4,weight:225,height:73,bmi:29.7,speedScore:106.9,production:{receivingPct:18.3,milestones:[1,4,4,4,-1],yardsPerGameT25:64.41,idsPerGame:0.29,gamesVsT25:17,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Rachaad White",year:2022,college:"ASU",stars:3,weight:214,height:72,bmi:29,speedScore:106.3,production:{receivingPct:29.9,milestones:[1,2,2,2,-1],yardsPerGameT25:141,idsPerGame:1.0,gamesVsT25:2,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},

  // 2023 class
  {name:"Jahmyr Gibbs",year:2023,college:"Alabama",stars:4,weight:202,height:69,bmi:29.8,speedScore:111.8,production:{receivingPct:15,milestones:[2,2,2,-1,-1],yardsPerGameT25:103.18,idsPerGame:0.82,gamesVsT25:11,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Bijan Robinson",year:2023,college:"Texas",stars:5,weight:215,height:71,bmi:30,speedScore:108.7,production:{receivingPct:7.3,milestones:[1,2,2,2,3],yardsPerGameT25:124,idsPerGame:1.1,gamesVsT25:10,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"De'Von Achane",year:2023,college:"Texas A&M",stars:4,weight:191,height:69,bmi:28.2,speedScore:109.7,production:{receivingPct:18.9,milestones:[1,2,2,3,-1],yardsPerGameT25:125.7,idsPerGame:0.9,gamesVsT25:10,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  {name:"Chase Brown",year:2023,college:"Illinois",stars:3,weight:210,height:70,bmi:30.1,speedScore:109.1,production:{receivingPct:12.8,milestones:[1,3,3,4,4],yardsPerGameT25:72.33,idsPerGame:0.33,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20}},
  
  // 2024 class
  {name:"Trey Benson",year:2024,college:"Florida St.",stars:3,weight:220,height:72,bmi:29.8,speedScore:100,production:{receivingPct:15,milestones:[2,2,-1,-1,-1],yardsPerGameT25:46.5,idsPerGame:0,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Jonathon Brooks",year:2024,college:"Texas",stars:4,weight:207,height:72,bmi:28.1,speedScore:100,production:{receivingPct:15,milestones:[3,3,3,3,-1],yardsPerGameT25:126.4,idsPerGame:1.4,gamesVsT25:5,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Blake Corum",year:2024,college:"Michigan",stars:4,weight:210,height:68,bmi:31.9,speedScore:100,production:{receivingPct:15,milestones:[1,2,3,3,-1],yardsPerGameT25:88.2,idsPerGame:1.3,gamesVsT25:10,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Marshawn Lloyd",year:2024,college:"USC",stars:4,weight:220,height:69,bmi:32.5,speedScore:100,production:{receivingPct:15,milestones:[3,3,-1,-1,-1],yardsPerGameT25:42.125,idsPerGame:0.625,gamesVsT25:8,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},

  // 2025 class
  {name:"Bhayshul Tuten",year:2025,college:"Virginia Tech",stars:0,weight:209,height:69,bmi:30.9,speedScore:120,production:{receivingPct:15,milestones:[2,2,2,-1,-1],yardsPerGameT25:65.75,idsPerGame:0.5,gamesVsT25:4,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Cam Skattebo",year:2025,college:"ASU",stars:0,weight:215,height:71,bmi:30,speedScore:100,production:{receivingPct:15,milestones:[1,2,2,2,2],yardsPerGameT25:125.38,idsPerGame:1.23,gamesVsT25:13,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Quinshon Judkins",year:2025,college:"Ohio State",stars:3,weight:221,height:71,bmi:30.8,speedScore:100,production:{receivingPct:15,milestones:[1,1,1,1,1],yardsPerGameT25:94.07,idsPerGame:1.0,gamesVsT25:15,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"TreVeyon Henderson",year:2025,college:"Ohio State",stars:5,weight:202,height:70,bmi:29,speedScore:100,production:{receivingPct:15,milestones:[1,1,1,1,-1],yardsPerGameT25:89.25,idsPerGame:0.83,gamesVsT25:12,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Omarion Hampton",year:2025,college:"UNC",stars:4,weight:220,height:72,bmi:29.8,speedScore:100,production:{receivingPct:15,milestones:[1,2,2,2,2],yardsPerGameT25:66,idsPerGame:0.4,gamesVsT25:5,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Kaleb Johnson",year:2025,college:"Iowa",stars:3,weight:224,height:73,bmi:29.6,speedScore:100,production:{receivingPct:15,milestones:[1,3,3,3,3],yardsPerGameT25:37.33,idsPerGame:0.33,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Ashton Jeanty",year:2025,college:"Boise State",stars:3,weight:208,height:68,bmi:31.6,speedScore:100,production:{receivingPct:15,milestones:[1,2,2,2,2],yardsPerGameT25:148.625,idsPerGame:1.0,gamesVsT25:8,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"RJ Harvey",year:2025,college:"UCF",stars:3,weight:205,height:68,bmi:31.2,speedScore:100,production:{receivingPct:15,milestones:[1,1,2,2,2],yardsPerGameT25:119,idsPerGame:1.0,gamesVsT25:9,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Quintrevion Wisner",year:2025,college:"Florida St.",stars:4,weight:194,height:72,bmi:26.3,speedScore:100,production:{receivingPct:15,milestones:[2,2,2,-1,-1],yardsPerGameT25:91.625,idsPerGame:0.25,gamesVsT25:16,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Woody Marks",year:2025,college:"USC",stars:3,weight:208,height:70,bmi:29.8,speedScore:97.9,production:{receivingPct:33.7,milestones:[2,5,5,5,-1],yardsPerGameT25:71.9,idsPerGame:0.33,gamesVsT25:21,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},
  {name:"Kyle Monangai",year:2025,college:"Rutgers",stars:3,weight:207,height:68,bmi:31.5,speedScore:92.5,production:{receivingPct:7.3,milestones:[1,3,3,3,-1],yardsPerGameT25:47.1,idsPerGame:0.1,gamesVsT25:10,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:20},is2025:true},

  // 2026 class
  {name:"Nicholas Singleton",year:2026,college:"Penn State",stars:5,weight:221,height:72,bmi:30,speedScore:123.4,production:{receivingPct:22.2,milestones:[1,1,3,3,-1],yardsPerGameT25:79.13,idsPerGame:0.81,gamesVsT25:16,scheduleDifficulty:30.2,yardsPerCarry:5.6,dominatorRating:23.4},is2026:true},
  {name:"Le'Veon Moss",year:2026,college:"Texas A&M",stars:4,weight:210,height:71,bmi:29.3,speedScore:110,production:{receivingPct:11.8,milestones:[3,-1,-1,-1,-1],yardsPerGameT25:74,idsPerGame:1.2,gamesVsT25:10,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:14.3},is2026:true},
  {name:"Kaytron Allen",year:2026,college:"Penn State",stars:4,weight:220,height:71.1,bmi:30.6,speedScore:102.7,production:{receivingPct:10.5,milestones:[1,1,3,-1,-1],yardsPerGameT25:73.94,idsPerGame:0.63,gamesVsT25:16,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:30.9},is2026:true},
  {name:"Jadarian Price",year:2026,college:"Notre Dame",stars:4,weight:203,height:70.5,bmi:30,speedScore:99.9,production:{receivingPct:8.7,milestones:[-1,-1,-1,-1,-1],yardsPerGameT25:37.63,idsPerGame:0.44,gamesVsT25:16,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:17.2},is2026:true},
  {name:"Emmett Johnson",year:2026,college:"Nebraska",stars:3,weight:202,height:70,bmi:29,speedScore:93.4,production:{receivingPct:22.2,milestones:[2,3,3,3,3],yardsPerGameT25:73.43,idsPerGame:0.29,gamesVsT25:7,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:36.3},is2026:true},
  {name:"Seth McGowan",year:2026,college:"Kentucky",stars:4,weight:215,height:71.5,bmi:29.5,speedScore:105.8,production:{receivingPct:23.9,milestones:[3,3,-1,-1,-1],yardsPerGameT25:87.5,idsPerGame:0.33,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:28},is2026:true},
  {name:"Jonah Coleman",year:2026,college:"Washington",stars:3,weight:228,height:69,bmi:33.7,speedScore:106.4,production:{receivingPct:21.5,milestones:[2,2,3,-1,-1],yardsPerGameT25:71.55,idsPerGame:0.45,gamesVsT25:20,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:25.8},is2026:true},
  {name:"Mike Washington Jr.",year:2026,college:"Arkansas",stars:3,weight:223,height:72.1,bmi:30.2,speedScore:126.9,production:{receivingPct:13.9,milestones:[4,4,4,-1,-1],yardsPerGameT25:107,idsPerGame:0.57,gamesVsT25:7,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:23.8},is2026:true},
  {name:"Jadyn Ott",year:2026,college:"Oklahoma",stars:4,weight:202,height:70.7,bmi:28.4,speedScore:100,production:{receivingPct:15,milestones:[1,1,1,2,-1],yardsPerGameT25:76.57,idsPerGame:0.86,gamesVsT25:14,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:15.7},is2026:true},
  {name:"Jeremiyah Love",year:2026,college:"Notre Dame",stars:4,weight:212,height:72,bmi:28.7,speedScore:117.3,production:{receivingPct:17.1,milestones:[2,2,2,3,3],yardsPerGameT25:85.59,idsPerGame:0.88,gamesVsT25:17,scheduleDifficulty:41.5,yardsPerCarry:6.7,dominatorRating:31.7},is2026:true},
  {name:"Roman Hemby",year:2026,college:"Indiana",stars:3,weight:210,height:72,bmi:28.48,speedScore:100,production:{receivingPct:15,milestones:[2,2,2,-1,-1],yardsPerGameT25:64.88,idsPerGame:0.29,gamesVsT25:17,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:19},is2026:true},
  {name:"Demond Claiborne",year:2026,college:"Wake Forest",stars:4,weight:195,height:70,bmi:28,speedScore:100,production:{receivingPct:15,milestones:[1,3,3,3,-1],yardsPerGameT25:71,idsPerGame:0.33,gamesVsT25:6,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:27.8},is2026:true},
  {name:"Adam Randall",year:2026,college:"Clemson",stars:4,weight:230,height:72,bmi:29.5,speedScore:112.2,production:{receivingPct:47.8,milestones:[4,4,-1,-1,-1],yardsPerGameT25:38,idsPerGame:0.33,gamesVsT25:9,scheduleDifficulty:20,yardsPerCarry:4,dominatorRating:25.9},is2026:true},
];

function initPlayers(){
  const seen=new Set();
  const base = RAW_PLAYERS.filter(p=>{ if(seen.has(p.name))return false; seen.add(p.name); return true; })
    .map(buildScores);
  const raws=base.map(p=>p.scores._raw);
  const mean=raws.reduce((a,b)=>a+b)/raws.length;
  const std=Math.sqrt(raws.map(x=>(x-mean)**2).reduce((a,b)=>a+b)/raws.length)||1;
  return base.map(p=>({...p, scores:{...p.scores, overall: Math.min(99,Math.max(1,Math.round(50+(p.scores._raw-mean)/std*18))), _mean:mean, _std:std}}));
}

const INIT = initPlayers();

function recomputeAll(players){
  const rebuilt = players.map(buildScores);
  const raws = rebuilt.map(p=>p.scores._raw);
  const mean=raws.reduce((a,b)=>a+b)/raws.length;
  const std=Math.sqrt(raws.map(x=>(x-mean)**2).reduce((a,b)=>a+b)/raws.length)||1;
  return rebuilt.map(p=>({...p, scores:{...p.scores, overall: Math.min(99,Math.max(1,Math.round(50+(p.scores._raw-mean)/std*18))), _mean:mean, _std:std}}));
}

const COLS=[
  {key:"name",label:"PLAYER",align:"left"},
  {key:"year",label:"YR",align:"center"},
  {key:"overall",label:"OVR",align:"center"},
  {key:"production",label:"PROD",align:"center",color:CAT.prod},
  {key:"body",label:"BODY",align:"center",color:CAT.body},
  {key:"speed",label:"SPD",align:"center",color:CAT.speed},
];

function Bar({v,c,max=100}){
  const pct=Math.min(Math.max((v/max)*100,0),100);
  return(<div style={{display:"flex",alignItems:"center",gap:4}}>
    <div style={{flex:1,height:5,background:"#1e2433",borderRadius:3,overflow:"hidden"}}>
      <div style={{width:`${pct}%`,height:"100%",background:c,borderRadius:3}}/>
    </div>
    <span style={{fontSize:10,color:"#94a3b8",minWidth:24,textAlign:"right"}}>{v}</span>
  </div>);
}

export default function App(){
  const [players,setPlayers]=useState(INIT);
  const [sel,setSel]=useState(null);
  const [filter,setFilter]=useState("all");
  const [sk,setSk]=useState("overall");
  const [sd,setSd]=useState("desc");
  const [edit,setEdit]=useState(false);
  const [formula,setFormula]=useState(false);

  const doSort=k=>{if(sk===k)setSd(d=>d==="desc"?"asc":"desc");else{setSk(k);setSd(k==="name"||k==="year"?"asc":"desc");}};

  const list=useMemo(()=>{
    let l=[...players];
    if(filter==="2025") l=l.filter(p=>p.is2025);
    else if(filter==="2026") l=l.filter(p=>p.is2026);
    else if(filter==="2027") l=l.filter(p=>p.is2027);
    else if(filter==="known") l=l.filter(p=>p.name in OUTCOME_TIERS);
    else if(filter==="hist") l=l.filter(p=>!p.is2025&&!p.is2026&&!p.is2027);
    l.sort((a,b)=>{
      const av=sk==="name"?a.name:sk==="year"?a.year:(a.scores[sk==="production"?"adjProd":sk]??0);
      const bv=sk==="name"?b.name:sk==="year"?b.year:(b.scores[sk==="production"?"adjProd":sk]??0);
      if(typeof av==="string") return sd==="asc"?av.localeCompare(bv):bv.localeCompare(av);
      return sd==="asc"?av-bv:bv-av;
    });
    return l;
  },[players,filter,sk,sd]);

  const selP=sel?players.find(p=>p.name===sel):null;

  const upd=useCallback((name,field,value)=>{
    setPlayers(prev=>{
      const updated=prev.map(p=>{
        if(p.name!==name) return p;
        const u={...p,production:{...p.production}};
        const n=Number(value);
        if(field==="stars") u.stars=Math.min(5,Math.max(0,n>=0?n:0));
        else if(field==="weight") u.weight=(n==null||Number.isNaN(n))?0:n;
        else if(field==="height") u.height=(n==null||Number.isNaN(n))?0:n;
        else if(field==="bmi") u.bmi=(n==null||Number.isNaN(n))?0:n;
        else if(field==="speedScore") u.speedScore=(n==null||Number.isNaN(n))?0:n;
        else if(field==="receivingPct") u.production.receivingPct=(n==null||Number.isNaN(n))?0:n;
        else if(field==="yardsPerGameT25") u.production.yardsPerGameT25=(n==null||Number.isNaN(n))?0:n;
        else if(field==="idsPerGame") u.production.idsPerGame=(n==null||Number.isNaN(n))?0:n;
        else if(field==="gamesVsT25") u.production.gamesVsT25=n??0;
        else if(field==="scheduleDifficulty") u.production.scheduleDifficulty=(n==null||Number.isNaN(n))?70:n;
        else if(field==="yardsPerCarry") u.production.yardsPerCarry=(n==null||Number.isNaN(n))?70:n;
        else if(field==="dominatorRating") u.production.dominatorRating=(n==null||Number.isNaN(n))?70:n;
        else if(field.startsWith("ms")){const idx=+field.replace("ms","");const ms=[...(u.production.milestones??[-1,-1,-1,-1,-1])];ms[idx]=n;u.production.milestones=ms;}
        return u;
      });
      return recomputeAll(updated);
    });
  },[]);

  const EF=({pn,field,val,step="0.1"})=>edit
    ?<input type="number" defaultValue={val} step={step} key={`${pn}-${field}-${val}`}
        onBlur={e=>upd(pn,field,e.target.value)} onKeyDown={e=>e.key==="Enter"&&upd(pn,field,e.target.value)}
        style={{background:"#0a1628",border:"1px solid #6366f1",color:"#e2e8f0",borderRadius:4,padding:"2px 6px",width:"80px",fontFamily:"inherit",fontSize:12,textAlign:"center"}}/>
    :<span style={{fontSize:13}}>{val}</span>;

  const thS=col=>({padding:"7px 8px",textAlign:col.align||"center",fontSize:10,color:sk===col.key?(col.color||"#a78bfa"):(col.color||"#475569"),borderBottom:"2px solid #1e293b",cursor:"pointer",whiteSpace:"nowrap",userSelect:"none",background:"#080d18"});

  return(
    <div style={{fontFamily:"'Courier New',monospace",background:"#080d18",minHeight:"100vh",color:"#e2e8f0"}}>

      {/* HEADER */}
      <div style={{background:"linear-gradient(135deg,#0f172a,#1a1040,#0f172a)",borderBottom:"1px solid #1e293b",padding:"10px 16px 8px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8}}>
          <div>
            <div style={{fontSize:9,letterSpacing:4,color:"#6366f1",marginBottom:1}}>NFL FANTASY ANALYTICS</div>
            <h1 style={{margin:0,fontSize:18,fontWeight:900}}>RB PROSPECT GRADER <span style={{fontSize:10,color:"#64748b",fontWeight:400}}>v5 · Gaussian + Z-Norm</span></h1>
            <div style={{fontSize:9,color:"#64748b",marginTop:1}}>Prod(78%) · Body(16%) · Speed(6%) · 0→50 default · Rec%→15 · {players.length} players</div>
          </div>
          <div style={{display:"flex",gap:6}}>
            <button onClick={()=>setFormula(f=>!f)} style={{background:formula?"#6366f1":"transparent",border:"1px solid #6366f1",color:formula?"#fff":"#6366f1",padding:"5px 10px",borderRadius:4,cursor:"pointer",fontSize:10,fontFamily:"inherit"}}>{formula?"▲ HIDE":"▼ FORMULA"}</button>
            <button onClick={()=>setEdit(e=>!e)} style={{background:edit?"#f59e0b":"transparent",border:`1px solid ${edit?"#f59e0b":"#64748b"}`,color:edit?"#000":"#64748b",padding:"5px 10px",borderRadius:4,cursor:"pointer",fontSize:10,fontFamily:"inherit",fontWeight:edit?700:400}}>{edit?"✎ ON":"✎ EDIT"}</button>
          </div>
        </div>
        <div style={{display:"flex",gap:10,marginTop:6,flexWrap:"wrap",fontSize:9}}>
          {[["#22c55e","#062412","T1 Green = Elite NFL (Kamara, Conner, Achane…)"],
            ["#60a5fa","#060f20","T2 Blue = Solid starter (Carson, Stevenson)"],
            ["#facc15","#181600","T3 Yellow = Inconsistent/depth (Pacheco, Hubbard…)"],
            ["#ef4444","#1c0404","Bust = 0 — assign manually"],
            ["#a78bfa",null,"Bold purple = 2026 prospect"],
            ["#fb923c",null,"Bold orange = 2027 prospect"]
          ].map(([c,bg,lbl])=>(
            <div key={c} style={{display:"flex",alignItems:"center",gap:4}}>
              {bg?<div style={{width:7,height:7,borderRadius:1,background:bg,border:`1px solid ${c}`}}/>:<div style={{width:7,height:7,borderRadius:1,border:`1px solid ${c}`}}/>}
              <span style={{color:c}}>{lbl}</span>
            </div>
          ))}
        </div>
      </div>

      {/* FORMULA PANEL */}
      {formula&&(
        <div style={{background:"#0a1628",borderBottom:"1px solid #1e293b",padding:"12px 16px",fontSize:10}}>
          <div style={{color:"#6366f1",fontWeight:700,marginBottom:8,letterSpacing:2}}>FORMULA v5 — GAUSSIAN BODY/SPEED · Z-SCORE NORMALIZATION</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(250px,1fr))",gap:12,color:"#94a3b8",lineHeight:1.7}}>
            <div><span style={{color:CAT.prod,fontWeight:700}}>PRODUCTION [78%]</span><br/>
              = rawProd × gameConf × stars × bodyDiscount<br/>
              Sub-weights: Milestones(40%) · YpgT25(40%) · Receiving(20%)
TDs removed to prevent inflated scoring vs weak defenses<br/>
              YpgT25+IDs/G = 60% of production — quality vs top competition</div>
            <div><span style={{color:"#e2e8f0",fontWeight:700}}>MILESTONES [14% of prod]</span><br/>
              800yd(40%)·1000yd(32%)·1200yd(14%)·1400yd(9%)·1600yd(5%)<br/>
              yr1=100·yr2=64·yr3=28·yr4=6·never=4-18<br/>
              Higher milestones capped at 88 to prevent non-P5 inflation</div>
            <div><span style={{color:CAT.body,fontWeight:700}}>BODY SCORE [16%] — GAUSSIAN</span><br/>
              Weight: ideal=215lb σ=9 → 200=64, 215=100, 225=89, 233=67<br/>
              Height: ideal=70.5in σ=1.5 → 68=52, 70=97, 72=79, 73=52<br/>
              BMI: ideal=30.5 σ=2.0 → 28=61, 30=98, 32=84, 33=61</div>
            <div><span style={{color:"#e2e8f0",fontWeight:700}}>BODY PROD DISCOUNT</span><br/>
              BMI&lt;27=0.70×·&lt;27.5=0.78×·&lt;28=0.86×·&lt;28.5=0.93×<br/>
              Height&gt;73=0.87×·&gt;73.5=0.80× — lean/tall bust risk<br/>
              Applied as multiplier on production only</div>
            <div><span style={{color:CAT.speed,fontWeight:700}}>SPEED [6%] — MONOTONIC</span><br/>
              85=32·90=44·95=51·100=58·105=68·110=77·115=81·120=88<br/>
              Faster is always better — no optimal peak<br/>
              Stars: 0★=0.93×…5★=1.04× (mild nudge only)</div>
            <div><span style={{color:"#e2e8f0",fontWeight:700}}>DEFAULTS · NO NULLS</span><br/>
              0/null → 50 (neutral) except stars; receivingPct → 15<br/>
              Z-score: Raw → 50 + Z×18 across 1–99</div>
          </div>
        </div>
      )}

      {/* FILTER BAR */}
      <div style={{display:"flex",gap:5,padding:"6px 16px",background:"#0a0f1e",borderBottom:"1px solid #1e293b",flexWrap:"wrap",alignItems:"center"}}>
        {[["all","All"],["known","Known Outcomes"],["hist","Historical"],["2025","2025"],["2026","2026"],["2027","2027"]].map(([f,l])=>(
          <button key={f} onClick={()=>setFilter(f)} style={{background:filter===f?"#1e293b":"transparent",border:`1px solid ${filter===f?"#6366f1":"#2d3748"}`,color:filter===f?"#e2e8f0":"#64748b",padding:"3px 8px",borderRadius:4,cursor:"pointer",fontSize:9,fontFamily:"inherit"}}>{l}</button>
        ))}
        <span style={{fontSize:9,color:"#475569",marginLeft:4}}>{list.length} players</span>
      </div>

      <div style={{display:"flex",height:"calc(100vh - 148px)"}}>

        {/* TABLE */}
        <div style={{flex:selP?"0 0 55%":"1 1 100%",overflowX:"auto",overflowY:"auto"}}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead>
              <tr>
                <th style={{...thS({key:"#",align:"center"}),width:26,paddingLeft:10}}>#</th>
                {COLS.map(col=>(<th key={col.key} onClick={()=>doSort(col.key)} style={thS(col)}>{col.label} {sk===col.key?(sd==="desc"?"▼":"▲"):"⇅"}</th>))}
                <th style={thS({key:"g",align:"center"})}>GRADE</th>
                <th style={thS({key:"o",align:"center"})}>OUTCOME</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p,i)=>{
                const tier=getTier(p.scores.overall);
                const isSel=selP?.name===p.name;
                const oc=getOutcomeBg(p.name);
                return(
                  <tr key={p.name} onClick={()=>setSel(isSel?null:p.name)} style={{cursor:"pointer",background:oc?oc.bg:(isSel?"#0f1e3a":i%2===0?"#080d18":"#090e1c"),borderLeft:isSel?`3px solid ${tier.color}`:oc?`3px solid ${oc.border}`:"3px solid transparent"}}>
                    <td style={{padding:"4px 4px 4px 8px",color:"#475569",fontSize:10}}>{i+1}</td>
                    <td style={{padding:"4px 8px"}}>
                      <div style={{fontWeight:(p.is2026||p.is2027)?700:400,color:p.is2027?"#fb923c":p.is2026?"#a78bfa":"#e2e8f0",fontSize:12,whiteSpace:"nowrap"}}>{p.name}</div>
                      <div style={{fontSize:9,color:"#475569"}}>{p.college}</div>
                    </td>
                    <td style={{padding:"4px 8px",textAlign:"center",fontSize:10,color:"#64748b"}}>{p.year}</td>
                    <td style={{padding:"4px 8px",textAlign:"center"}}><span style={{fontSize:14,fontWeight:900,color:tier.color}}>{p.scores.overall}</span></td>
                    <td style={{padding:"4px 8px",textAlign:"center",color:CAT.prod,fontWeight:sk==="production"?700:400,fontSize:11}}>{p.scores.adjProd}</td>
                    <td style={{padding:"4px 8px",textAlign:"center",color:CAT.body,fontWeight:sk==="body"?700:400,fontSize:11}}>{p.scores.body}</td>
                    <td style={{padding:"4px 8px",textAlign:"center",color:CAT.speed,fontWeight:sk==="speed"?700:400,fontSize:11}}>{p.scores.speed}</td>
                    <td style={{padding:"4px 8px",textAlign:"center"}}><span style={{fontSize:8,padding:"2px 5px",borderRadius:3,background:tier.bg,color:tier.color,border:`1px solid ${tier.color}40`,letterSpacing:1}}>{tier.label.toUpperCase()}</span></td>
                    <td style={{padding:"4px 8px",textAlign:"center"}}>
                      {oc?<span style={{fontSize:9,padding:"2px 5px",borderRadius:3,background:oc.bg,color:oc.text,border:`1px solid ${oc.border}`,fontWeight:700}}>{oc.label}</span>
                        :p.is2025?<span style={{fontSize:9,color:"#64748b"}}>2025</span>
                        :p.is2026?<span style={{fontSize:9,color:"#a78bfa",fontWeight:700}}>2026</span>
                        :p.is2027?<span style={{fontSize:9,color:"#fb923c",fontWeight:700}}>2027</span>
                        :<span style={{fontSize:9,color:"#2d3748"}}>—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* DETAIL PANEL */}
        {selP&&(()=>{
          const oc=getOutcomeBg(selP.name); const tier=getTier(selP.scores.overall);
          return(
            <div style={{flex:"0 0 45%",borderLeft:"1px solid #1e293b",padding:14,overflowY:"auto",background:"#080d18"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                <div>
                  <div style={{fontSize:9,color:"#6366f1",letterSpacing:2,marginBottom:1}}>{selP.college} · {selP.year}</div>
                  <h2 style={{margin:0,fontSize:16,fontWeight:900,color:selP.is2027?"#fb923c":selP.is2026?"#a78bfa":"#f8fafc"}}>{selP.name}</h2>
                  {oc&&<div style={{fontSize:8,marginTop:3,padding:"1px 7px",borderRadius:3,display:"inline-block",background:oc.bg,color:oc.text,border:`1px solid ${oc.border}`}}>{oc.label} KNOWN OUTCOME</div>}
                </div>
                <button onClick={()=>setSel(null)} style={{background:"transparent",border:"1px solid #2d3748",color:"#64748b",width:22,height:22,borderRadius:4,cursor:"pointer",fontSize:11}}>✕</button>
              </div>

              <div style={{background:"linear-gradient(135deg,#0f172a,#1a1040)",border:`1px solid ${tier.color}40`,borderRadius:7,padding:"10px 13px",marginBottom:10,display:"flex",alignItems:"center",gap:12}}>
                <div>
                  <div style={{fontSize:34,fontWeight:900,color:tier.color,lineHeight:1}}>{selP.scores.overall}</div>
                  <div style={{fontSize:7,color:tier.color,letterSpacing:1,marginTop:1}}>{tier.label.toUpperCase()}</div>
                </div>
                <div style={{flex:1}}>
                  {[["PRODUCTION",CAT.prod,"adjProd"],["BODY",CAT.body,"body"],["SPEED",CAT.speed,"speed"]].map(([lbl,c,k])=>(
                    <div key={k} style={{marginBottom:5}}>
                      <div style={{fontSize:8,color:c,marginBottom:1}}>{lbl}</div>
                      <Bar v={selP.scores[k]} c={c}/>
                    </div>
                  ))}
                  <div style={{marginTop:5,fontSize:9,color:"#475569",display:"flex",gap:8,flexWrap:"wrap"}}>
                    <span>rawProd:<span style={{color:"#e2e8f0"}}> {selP.scores._rp}</span></span>
                    <span>conf:<span style={{color:"#e2e8f0"}}> {(selP.scores._conf*100).toFixed(0)}%</span></span>
                    <span>BPD:<span style={{color:selP.scores._bpd<0.95?"#f97316":"#e2e8f0"}}> {(selP.scores._bpd*100).toFixed(0)}%</span></span>
                  </div>
                </div>
              </div>

              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:5,marginBottom:8}}>
                {[["Stars","stars",selP.stars,"1"],["Weight lb","weight",selP.weight,"1"],["Height in","height",selP.height,"0.1"],["BMI","bmi",selP.bmi,"0.1"],["Speed Score","speedScore",selP.speedScore,"0.1"],["Rec %","receivingPct",selP.production.receivingPct,"0.1"],["Yds/G T25","yardsPerGameT25",selP.production.yardsPerGameT25,"0.1"],["IDs/G T25","idsPerGame",selP.production.idsPerGame,"0.01"],["Games T25","gamesVsT25",selP.production.gamesVsT25,"1"],["Sched Diff %","scheduleDifficulty",selP.production.scheduleDifficulty ?? 70,"0.1"],["Yds/Carry","yardsPerCarry",selP.production.yardsPerCarry ?? 70,"0.1"],["Dominator","dominatorRating",selP.production.dominatorRating ?? 70,"0.1"]].map(([lbl,fld,val,stp])=>(
                  <div key={fld} style={{background:"#0a0f1e",border:"1px solid #1e293b",borderRadius:4,padding:"4px 8px"}}>
                    <div style={{fontSize:8,color:"#64748b",marginBottom:1}}>{lbl}</div>
                    <EF pn={selP.name} field={fld} val={val} step={stp}/>
                  </div>
                ))}
              </div>

              <div style={{background:"#0a0f1e",border:"1px solid #1e293b",borderRadius:4,padding:"8px 10px"}}>
                <div style={{fontSize:8,color:CAT.prod,letterSpacing:1,marginBottom:4}}>MILESTONES — yr to reach (1=yr1 best · -1=never)</div>
                <div style={{fontSize:8,color:"#475569",marginBottom:6}}>Weights: 800yd(40%)·1000yd(32%)·1200yd(14%)·1400yd(9%)·1600yd(5%)</div>
                <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                  {[800,1000,1200,1400,1600].map((mi,i)=>{
                    const yr=selP.production.milestones?.[i] ?? -1;
                    const col=({1:"#22c55e",2:"#60a5fa",3:"#facc15",4:"#f97316",5:"#ef4444"})[yr]||"#475569";
                    return(
                      <div key={mi} style={{textAlign:"center"}}>
                        <div style={{fontSize:9,color:"#64748b",marginBottom:2}}>{mi>=1000?`${mi/1000}k`:mi}</div>
                        <input
                          type="number"
                          defaultValue={yr}
                          disabled={!edit}
                          min={-1}
                          max={5}
                          step={1}
                          key={`${selP.name}-ms${i}-${yr}`}
                          onBlur={e=>upd(selP.name,`ms${i}`,e.target.value)}
                          onKeyDown={e=>e.key==="Enter"&&upd(selP.name,`ms${i}`,e.target.value)}
                          style={{
                            width:34,
                            textAlign:"center",
                            background:"#0a1628",
                            border:`1px solid ${edit ? "#6366f1" : "#1e293b"}`,
                            color:col,
                            borderRadius:4,
                            padding:"2px 4px",
                            fontSize:11,
                            fontFamily:"inherit"
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              {!edit&&<div style={{marginTop:6,fontSize:9,color:"#475569",textAlign:"center",padding:"4px",border:"1px dashed #2d3748",borderRadius:4}}>Enable ✎ EDIT to modify any value</div>}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
