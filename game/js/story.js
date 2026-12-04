'use strict';

// A mission owns objectives, deployment, role assignments and narrative events.
// Battle remains the single fixed-tick combat authority; cameras only read it.
const DEATH_GATE = Object.freeze({
  id:'death-gate', title:'THE DEATH GATE', total:2000, initial:180,
  waveSize:32, waveInterval:.55, sealSeconds:12, timeLimit:120,
  gateX:1440, gateY:1300, giantX:1800, altarX:2020, mageX:2200
});
class DeathGateMission {
  constructor(battle, options = {}) {
    this.config = {...DEATH_GATE,...options};
    const c=this.config;
    if(!Number.isInteger(c.total)||c.total<1||c.total>MAX-14||
       !Number.isInteger(c.initial)||c.initial<1||!Number.isInteger(c.waveSize)||c.waveSize<1||
       !Number.isFinite(c.waveInterval)||c.waveInterval<=0||
       !Number.isFinite(c.sealSeconds)||c.sealSeconds<=0||
       !Number.isFinite(c.timeLimit)||c.timeLimit<=0) throw Error('Invalid Death Gate mission configuration');
    this.id=c.id;this.gate={x:c.gateX,y:c.gateY};this.altar={x:c.altarX,y:c.gateY};
    this.hold={x:c.giantX,y:c.gateY};this.rings=0;this.progress=0;
    this.channeling=false;this.interruptedUntil=0;this.spawned=0;this.nextWave=c.waveInterval;
    this.events=[];this.once=new Set();this.runner=new Uint8Array(MAX);
    this.knights=[];this.guards=[];this.slots=new Map();this.threat=-1;this.interceptor=-1;
    this.result=null;this.closed=false;
    this.obstacles=[-1,1].flatMap(sign=>[
      {x:c.gateX-8,y:c.gateY+sign*112,r:26},
      {x:c.giantX+70,y:c.gateY+sign*155,r:25},
      {x:c.altarX+45,y:c.gateY+sign*170,r:22}
    ]);
    this.giant=battle.n;battle.add(0,4,c.giantX,c.gateY);
    this.mage=battle.n;battle.add(0,5,c.mageX,c.gateY);
    for(let k=0;k<12;k++){
      const i=battle.n,side=k%2?1:-1,row=k>>1;
      this.knights.push(i);
      battle.add(0,1,c.mageX-52-row*28,c.gateY+side*(30+(row%3)*25));
    }
    this.spawn(battle,Math.min(c.initial,c.total));
    battle.rebuild();battle.captureDeployment();
  }
  emit(b,kind,x,y,priority,once=true){
    if(once&&this.once.has(kind))return;
    if(once)this.once.add(kind);
    // Small bounded log; repeated interruptions are sampled, never every hit.
    this.events.push({kind,tick:b.tick,time:b.time,x,y,priority});
    if(this.events.length>256)this.events.shift();
  }
  spawn(b,count){
    const c=this.config;
    for(let n=0;n<count&&this.spawned<c.total;n++){
      const i=b.n;
      const offset=(b.rnd()-.5)*155;
      const x=c.gateX+22+b.rnd()*Math.min(112,this.spawned< c.initial?112:42);
      if(!b.add(1,0,x,c.gateY+offset))break;
      this.runner[i]=this.spawned%5===4?1:0;
      b.previousAngle[i]=b.angle[i]=0;
      this.spawned++;
    }
  }
  beforeTick(b,dt){
    if(this.closed)return;
    while(this.spawned<this.config.total&&b.time+1e-8>=this.nextWave){
      this.spawn(b,this.config.waveSize);this.nextWave+=this.config.waveInterval;
    }
  }
  prepare(b){
    const mx=b.x[this.mage],my=b.y[this.mage];
    this.guards=this.knights.filter(i=>b.alive[i]);this.slots.clear();
    let threat=-1,dist=145*145;
    for(let i=14;i<b.n;i++)if(b.alive[i]){
      const d=(b.x[i]-mx)**2+(b.y[i]-my)**2;
      if(d<dist){threat=i;dist=d;}
      if(b.x[i]>this.hold.x+75)this.emit(b,'breach',b.x[i],b.y[i],80);
    }
    this.threat=threat;this.interceptor=-1;
    if(threat>=0){
      let best=Infinity;
      for(const i of this.guards){
        const d=(b.x[i]-b.x[threat])**2+(b.y[i]-b.y[threat])**2;
        if(d<best){best=d;this.interceptor=i;}
      }
      if(this.interceptor>=0)this.emit(b,'guard-response',mx,my,85);
    }
    const others=this.guards.filter(i=>i!==this.interceptor);
    for(let rank=0;rank<others.length;rank++){
      const i=others[rank],outer=rank<Math.floor(others.length/2)&&b.alive[this.giant];
      const side=rank%2?1:-1;
      const row=rank>>1;
      if(outer){
        this.slots.set(i,{x:Math.min(mx-35,this.hold.x+105+row*12),y:my+side*(66+row*12)});
      }else{
        const innerRank=rank-Math.floor(others.length/2);
        const angle=Math.PI+(innerRank*.9)*(side);
        this.slots.set(i,{x:mx+Math.cos(angle)*37,y:my+Math.sin(angle)*37});
      }
    }
  }
  intent(b,i,target){
    const x=b.x[i],y=b.y[i],c=this.config;
    if(i===this.mage){
      const d=Math.hypot(x-this.altar.x,y-this.altar.y);
      return {target:d<=27?-1:target,goal:this.altar};
    }
    if(i===this.giant){
      // Engage a local threat, but never abandon the gate-to-altar corridor.
      if(target<0||Math.hypot(b.x[target]-this.hold.x,b.y[target]-this.hold.y)>110||
         Math.hypot(x-this.hold.x,y-this.hold.y)>85)
        return {target:target>=0&&Math.hypot(b.x[target]-x,b.y[target]-y)<34?target:-1,goal:this.hold};
      return null;
    }
    if(b.team[i]===0&&b.type[i]===1){
      if(i===this.interceptor&&this.threat>=0&&b.alive[this.threat]){
        const j=this.threat,d=Math.hypot(b.x[j]-x,b.y[j]-y);
        return d>18?{target:j,goal:{x:b.x[j],y:b.y[j]}}:{target:j};
      }
      const goal=this.slots.get(i)||{x:b.x[this.mage]-30,y:b.y[this.mage]};
      const near=target>=0&&b.alive[target]&&Math.hypot(b.x[target]-x,b.y[target]-y)<25;
      return {target:near?target:-1,goal};
    }
    if(this.runner[i]&&b.alive[this.mage]){
      const side=i%2?1:-1;
      // Run through a real side lane, not through the giant or stone pillars.
      if(b.alive[this.giant]&&x<this.hold.x+76){
        const lane=c.gateY+side*106;
        const goal=Math.abs(y-lane)>24?{x:Math.max(x,this.hold.x-150),y:lane}:{x:this.hold.x+105,y:lane};
        const near=target>=0&&Math.hypot(b.x[target]-x,b.y[target]-y)<15;
        return {target:near?target:-1,goal,speed:1.20};
      }
      return {target:this.mage,speed:1.20};
    }
    return null;
  }
  resolveObstacles(b,i,r){
    let x=b.x[i],y=b.y[i];
    for(const o of this.obstacles){
      let dx=x-o.x,dy=y-o.y,d=Math.hypot(dx,dy),min=r+o.r;
      if(d>=min)continue;
      if(d<.001){dx=b.px[i]-o.x;dy=b.py[i]-o.y;d=Math.hypot(dx,dy);}
      if(d<.001){dx=i%2?1:-1;dy=0;d=1;}
      x=o.x+dx/d*min;y=o.y+dy/d*min;
    }
    b.x[i]=clamp(x,r,W-r);b.y[i]=clamp(y,r,H-r);
  }
  onHit(b,i){
    if(i===this.mage&&this.channeling&&b.hp[i]>0){
      if(b.time>=this.interruptedUntil)this.emit(b,'interrupted',b.x[i],b.y[i],95,false);
      this.interruptedUntil=b.time+1.15;this.channeling=false;
    }
    if(i===this.giant&&b.hp[i]<=TYPES[4].hp*.5)this.emit(b,'giant-wounded',b.x[i],b.y[i],75);
  }
  onSlam(b,i){if(i===this.giant)this.emit(b,'first-slam',b.x[i],b.y[i],65);}
  afterTick(b,dt){
    if(!b.alive[this.giant])this.emit(b,'giant-fallen',b.x[this.giant],b.y[this.giant],90);
    const survivors=this.knights.filter(i=>b.alive[i]);
    if(survivors.length===1)this.emit(b,'last-knight',b.x[survivors[0]],b.y[survivors[0]],85);
    if(!b.alive[this.mage]){
      this.result='MAGE FALLEN';this.channeling=false;b.winner=1;b.reason='MageFallen';
      this.emit(b,'mage-fallen',b.x[this.mage],b.y[this.mage],100);return;
    }
    const mx=b.x[this.mage],my=b.y[this.mage];
    this.channeling=Math.hypot(mx-this.altar.x,my-this.altar.y)<=27&&b.time>=this.interruptedUntil;
    if(this.channeling){
      this.emit(b,'seal-start',this.altar.x,this.altar.y,70);
      if(this.rings===2)this.emit(b,'final-seal',this.altar.x,this.altar.y,92);
      this.progress=Math.min(1,this.progress+dt/this.config.sealSeconds);
      b.attack[this.mage]=Math.max(b.attack[this.mage],.13);
      if(this.progress>=1-1e-9){
        this.rings++;this.progress=0;
        this.emit(b,'seal-'+this.rings,this.altar.x,this.altar.y,85+this.rings*5);
        b.soundEvent('impact',5,this.altar.x,this.altar.y,0,1.2);
      }
      if(this.rings===3){
        this.closed=true;this.channeling=false;
        this.result=!b.alive[this.giant]?'THE FALLEN GUARDIAN':survivors.length===1?'THE LAST KNIGHT':'GATE SEALED';
        b.winner=0;b.reason='GateSealed';return;
      }
    }
    if(b.time>=this.config.timeLimit){
      this.result='TIME EXPIRED';b.winner=1;b.reason='SealTimeout';this.channeling=false;
    }
  }
  cameraCue(b){
    let best=null;
    for(const event of this.events){
      if(b.time-event.time>4.5)continue;
      if(!best||event.priority>best.priority||event.priority===best.priority&&event.tick>best.tick)best=event;
    }
    if(best)return best;
    if(this.rings===2||this.threat>=0||!b.alive[this.giant])return {kind:'altar',x:this.altar.x,y:this.altar.y,priority:80};
    return null;
  }
}
function setupDeathGate(battle,options){
  battle.reset();
  battle.story=new DeathGateMission(battle,options);
  return battle.story;
}
