'use strict';

// A shared set of painted, faceted miniatures for the tactical sprites and WebGL.
// Local limb meshes run from z=0 at the first joint to z=1 at the next joint.
const PAINT = {
  cloth:0, fold:1, piping:2, ink:3, leather:4, hide:5, iron:6, steel:7, silver:8,
  brass:9, gold:10, skin:11, shade:12, moss:13, pale:14, stone:15, bone:16,
  wood:17, ember:18, light:19, eye:20, olive:21, oliveShade:22, oliveDeep:23
};
const FIGURE_COLORS = [
  ['#368bd4','#153b68','#8cdeef'], ['#d85344','#722c37','#ffc293']
].map(team=>[...team,'#232633','#543738','#996745','#435569','#8298a4','#d4e6e5',
  '#a57436','#f1c46d','#dfab82','#a37360','#799471','#b1c794','#75847e','#e6d7ab',
  '#82573b','#ff9d3c','#fff2b4','#c4f489','#9fa55c','#7b8046','#555b34']);
function makeFigureMesh(kind, detail=2) {
  const compact=detail<2;
  const vertices=[], indices=[];
  const m=PAINT, j=JOINT, sides=compact?6:10;
  let joint=j.chest;
  function face(points,material) {
    const outer=figureCross(figureSub(points[1],points[0]),figureSub(points[2],points[0]));
    if(Math.hypot(...outer)<1e-8)return;
    const n=figureUnit(outer), first=vertices.length/8;
    for(const p of points) vertices.push(...p,...n,material,joint);
    for(let i=1;i<points.length-1;i++)indices.push(first,first+i,first+i+1);
  }
  // Share normals within one organic primitive only, never across eyes, seams or cloth.
  function softenPlanes(first,amount) {
    const normals=new Map(), keys=[];
    for(let i=first;i<vertices.length;i+=8) {
      const key=vertices.slice(i,i+3).join(','), sum=normals.get(key)||[0,0,0];
      for(let axis=0;axis<3;axis++)sum[axis]+=vertices[i+3+axis];
      normals.set(key,sum);keys.push(key);
    }
    for(const [key,sum] of normals)normals.set(key,figureUnit(sum));
    for(let i=first,k=0;i<vertices.length;i+=8,k++){
      const avg=normals.get(keys[k]);
      const n=figureUnit(avg.map((v,axis)=>vertices[i+3+axis]*(1-amount)+v*amount));
      for(let axis=0;axis<3;axis++)vertices[i+3+axis]=n[axis];
    }
  }
  // Ascending rings. An optional colour on a ring paints the band above it.
  function loft(rows,material,count=sides,start=Math.PI/count) {
    const first=vertices.length;
    let prev=null;
    for(let h=0;h<rows.length;h++){
      const [z,rx,ry,x=0,y=0]=rows[h];
      const ring=Array.from({length:count},(_,i)=>{
        const a=i*TAU/count+start;
        return [x+rx*Math.cos(a),y+ry*Math.sin(a),z];
      });
      if(prev)for(let i=0;i<count;i++) {
        const next=(i+1)%count;
        face([prev[i],prev[next],ring[next],ring[i]],rows[h-1][5]??material);
      }
      if(!h)face([...ring].reverse(),kind===0?(rows[h][5]??material):material);
      if(h===rows.length-1)face(ring,material);
      prev=ring;
    }
    const organic=material===m.skin||material===m.moss||material===m.pale||material>=m.olive;
    if(detail>0&&organic)softenPlanes(first,kind===0?(joint===j.head?.38:.55):.66);
  }
  function oval(x,y,z,rx,ry,rz,material,count=sides) {
    if(kind===0&&detail>0&&material>=m.olive) {
      const steps=compact||rz<.09?4:5;
      const rings=Array.from({length:steps},(_,i)=>{
        const latitude=-1.36+2.72*i/(steps-1), r=Math.cos(latitude);
        return [z+rz*Math.sin(latitude),rx*r,ry*r,x,y];
      });
      loft(rings,material,compact?Math.min(count,6):Math.min(count,7));
    } else loft([[z-rz,rx*.43,ry*.43,x,y],[z-rz*.24,rx,ry,x,y],
      [z+rz*.45,rx*.90,ry*.90,x,y],[z+rz,rx*.42,ry*.42,x,y]],material,count);
  }
  // Low-profile articulated-looking digits sharing the existing hand/foot joint.
  // Each section gives x, center y/z and the two cross-section radii.
  function softDigit(rows,paint) {
    const start=vertices.length;
    const ring=([x,y,z,w,h])=>[[-.64,-1],[.64,-1],[1,-.25],[.73,.78],
      [-.73,.78],[-1,-.25]].map(([a,b])=>[x,y+a*w,z+b*h]);
    let prev=ring(rows[0]);
    face([...prev].reverse(),paint);
    for(const row of rows.slice(1)) {
      const next=ring(row);
      for(let i=0;i<next.length;i++){
        const n=(i+1)%next.length;
        face([prev[i],prev[n],next[n],next[i]],paint);
      }
      prev=next;
    }
    face(prev,paint);
    softenPlanes(start,.47);
  }
  function rod(a,b,r,material,tip=r,count=compact?4:6) {
    const basis=figureSegment(a,b);
    const rings=[r,tip].map((radius,end)=>Array.from({length:count},(_,i)=>{
      const t=i*TAU/count;
      return figurePoint(basis,[Math.cos(t)*radius,Math.sin(t)*radius,end]);
    }));
    const [lo,hi]=rings;
    face([...lo].reverse(),material);
    for(let i=0;i<count;i++) {
      const q=(i+1)%count;
      if(tip===0)face([lo[i],lo[q],b],material);
      else face([lo[i],lo[q],hi[q],hi[i]],material);
    }
    if(tip)face(hi,material);
  }
  function diamond(a,b,width,material,edge) {
    const base=figureSegment(a,b);
    const mid=[[width,0,.37],[0,width*.44,.37],[-width,0,.37],[0,-width*.44,.37]]
      .map(v=>figurePoint(base,v));
    for(let i=0;i<4;i++){
      const q=(i+1)%4;
      face([a,mid[q],mid[i]],i%2?edge:material);
      face([b,mid[i],mid[q]],i%2?edge:material);
    }
  }
  // A double-sided strip of fabric or trim with a visible thickness.
  function panel(points,material) {
    face(points,material);
    face([...points].reverse(),material);
  }
  function strap(a,b,width,material) { rod(a,b,width,material,width,4); }
  function cape(length,width) {
    const columns=compact?4:6,bones=[j.cape,j.capeMid,j.capeHem];
    let progress=0;
    for(let section=0;section<3;section++) {
      joint=bones[section];
      const drop=length*FIGURE_CAPE_SECTIONS[section];
      const rows=Array.from({length:3},(_,row)=>Array.from({length:columns+1},(_,column)=>{
        const u=column/columns,v=row/2,along=progress+v*FIGURE_CAPE_SECTIONS[section];
        const fold=-Math.sin(Math.PI*v)*(.035+.055*Math.sin(u*Math.PI*4)**2);
        const scallop=section===2&&row===2?.040*Math.sin(u*Math.PI*3)**2:0;
        return [fold,(u*2-1)*width*(.93+along*.18),-drop*v+scallop];
      }));
      for(let row=0;row<2;row++)for(let column=0;column<columns;column++) {
        const points=[rows[row][column],rows[row][column+1],rows[row+1][column+1],rows[row+1][column]];
        face(points,column%3===0?m.fold:m.cloth);
        face([...points].reverse(),m.fold);
      }
      if(!compact) {
        for(const edge of [0,columns])for(let row=0;row<2;row++)strap(rows[row][edge],rows[row+1][edge],.014,m.piping);
        if(section===2)for(let column=0;column<columns;column++)strap(rows[2][column],rows[2][column+1],.018,m.gold);
      }
      progress+=FIGURE_CAPE_SECTIONS[section];
    }
  }
  function grippingHand(size,material,sign,hook=false) {
    const point=(x,y,z)=>[x*size,y*size,z*size];
    oval(0,.025*size,.122*size,.161*size,.090*size,.093*size,material,compact?5:8);
    oval(0,.025*size,.207*size,.103*size,.083*size,.055*size,material,compact?5:7);
    // Four separate fingers wrap around the handle. Their bases meet the palm;
    // the thumb crosses the outside of the grip instead of piercing the shaft.
    for(const finger of (compact?[-.085,.085]:[-.120,-.040,.040,.120])) {
      const radius=(compact?.058:.035)*size;
      const reach=hook?.045:.080;
      rod(point(finger,-.012,.126),point(finger,-.104,.045),radius,material,radius*.94,4);
      rod(point(finger,-.104,.045),point(finger,-.080,-reach),radius*.94,material,radius*.84,4);
      if(!compact)rod(point(finger,-.080,-reach),point(finger,.012,-reach-.015),radius*.84,material,radius*.69,4);
    }
    rod(point(-sign*.15,.065,.148),point(-sign*.125,.131,.040),.049*size,material,.043*size,5);
    rod(point(-sign*.125,.131,.040),point(-sign*.030,.099,-.025),.043*size,material,.034*size,5);
    if(knight&&!compact) {
      for(const finger of [-.12,-.04,.04,.12])oval(finger,.002,.175,.033,.034,.026,m.steel,5);
    }
  }
  const zombie=kind===0, knight=kind===1, spear=kind===2, archer=kind===3, giant=kind===4, mage=kind===5;
  const flesh=zombie?m.olive:giant?m.moss:m.skin;
  const shoulder=giant?.84:zombie?.52:.64;
  // At a few pixels tall, keep the outline, team cloth and signature implement.
  // These limbs use the same joints and contact frames as the close-up models.
  if(detail===0) {
    for(const side of [0,3]) {
      joint=j.rightThigh+side;rod([0,0,0],[0,0,1],giant?.26:.19,m.fold,.15,3);
      joint++;rod([0,0,0],[0,0,1],giant?.23:.16,m.leather,.15,3);
      joint++;loft([[-.18,.28,giant?.21:.155,.09],[.075,.22,giant?.18:.13,.045]],knight?m.iron:m.leather,4);
      joint=j.rightArm+side;rod([0,0,0],[0,0,1],giant?.32:.21,knight?m.steel:m.cloth,.13,3);
      joint++;rod([0,0,0],[0,0,1],giant?.24:.16,knight?m.iron:flesh,.13,3);
    }
    joint=j.chest;
    loft([[-.23,.33,shoulder*.78],[.84,.40,shoulder*1.16],[1.05,.26,shoulder*.64]],m.cloth,4);
    if(mage)loft([[-.97,.55,.74],[-.12,.34,.48]],m.fold,4);
    joint=j.head;
    if(zombie)loft([[-.13,.27,.38,.08],[.33,.49,.56,.04],[.63,.45,.53,.01],
      [.87,.28,.34,-.035]],flesh,5);
    else loft([[0,.24,.29,.06],[.44,.40,.40],[mage?1.26:.80,mage?.035:.26,mage?.04:.27,-.08]],
      knight?m.steel:spear?m.brass:archer||mage?m.fold:flesh,5);
    joint=j.weapon;
    if(knight) {
      diamond([.16,0,0],[1.95,0,0],.19,m.silver,m.steel);
      joint=j.leftHand;
      face([[.18,-.42,.46],[.24,.42,.46],[.29,0,-.66]],m.brass);
      face([[.20,-.34,.40],[.27,.34,.40],[.32,0,-.50]],m.cloth);
    } else if(spear) {
      rod([-.94,0,0],[2.72,0,0],.081,m.wood,.07,3);
      diamond([2.61,0,0],[3.38,0,0],.17,m.silver,m.steel);
    } else if(archer) {
      for(const tip of FIGURE_BOW_TIPS)rod([0,0,0],tip,.090,m.brass,.040,3);
      for(const bone of [j.stringTop,j.stringBottom]) {
        joint=bone;rod([0,0,0],[0,0,1],.024,m.bone,.024,3);
      }
    } else if(giant) {
      rod([-.31,0,0],[1.55,0,0],.13,m.wood,.15,3);
      loft([[-.46,.43,.36,1.50],[.40,.49,.41,1.48]],m.stone,4);
    } else if(mage) {
      rod([-.96,0,0],[1.51,0,0],.097,m.wood,.09,3);
      diamond([1.38,0,0],[2.02,0,0],.20,m.ember,m.light);
    }
    return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
  }
  // Boots, greaves and articulated arms give each stride a visible contact foot.
  for(let side=0;side<2;side++) {
    const delta=side*3, s=side?1:-1;
    joint=j.rightThigh+delta;
    const thick=giant?.29:zombie?.17:.20;
    loft([[0,thick*.84,thick*.95],[.28,thick*1.13,thick*1.06,.025],
      [.72,thick*.91,thick*.80,.023],[1,thick*.72,thick*.76]],giant?m.hide:m.leather);
    joint++;
    if(zombie) {
      // One connected leg surface: cloth to skin at the torn hem.
      loft([[-.14,thick*.96,thick*.99,0,0,m.leather],
        [.17,thick*1.03,thick*1.02,-.023,0,m.leather],
        [.36,thick*.92,thick*.91,-.035,0,m.leather],
        [.40,thick*.78,thick*.79,-.034,0,flesh],
        [.72,thick*.70,thick*.66,-.028,0,flesh],
        [1,thick*.63,thick*.65]],flesh);
      if(!compact)panel([[thick*.65,-thick*.49,.325],[thick*.77,thick*.57,.349],
        [thick*.62,thick*.30,.480],[thick*.57,-thick*.21,.412]],m.leather);
    }else loft([[0,thick*.80,thick*.85],[.31,thick*.96,thick*.87,-.036],
      [.69,thick*.72,thick*.68,-.026],[1,thick*.59,thick*.63]],knight?m.iron:spear?m.brass:m.leather);
    if(!compact&&(knight||spear||giant)) {
      loft([[.06,thick,thick],[.22,thick*1.05,thick],[.74,thick*.73,thick*.8]],knight?m.steel:giant?m.hide:m.brass,6);
    }
    joint++;
    if(zombie) {
      // Flat broad forefoot; toes round off independently without lowering the sole.
      const width=compact?.219:.253;
      loft([[-.18,.288,width,.095,0,m.oliveShade],[-.144,.324,width,.102,0,m.oliveShade],
        [-.086,.326,width,.103],[-.026,.275,width*.96,.091],
        [.045,.22,.177,.054],[.152,.156,.140,-.021]],flesh,compact?8:10);
      if(!compact)for(let toe=0;toe<4;toe++) {
        const y=(toe-1.35)*s*.119;
        const length=[.524,.502,.461,.407][toe],w=[.074,.059,.054,.049][toe];
        softDigit([[.23,y*.79,-.104,w*.85,.043],[length-.069,y,-.113,w,.058],
          [length-.020,y*1.10,-.114,w*.89,.050],[length,y*1.12,-.114,w*.57,.030]],flesh);
      }
    }
    else loft([[-.18,.31,thick*.94,.105,0,m.ink],[-.13,.34,thick,.12],
      [-.045,.33,thick,.13],[.06,.24,thick*.92,.04],[.16,.15,thick*.78,-.035]],
      knight?m.iron:m.leather);
    joint=j.rightArm+delta;
    const arm=giant?.32:zombie?.182:.195;
    loft([[-.05,arm*.66,arm*.71],[.16,arm*1.09,arm],[.52,arm*.93,arm*.86,.023],
      [1,arm*.67,arm*.68]],(knight||mage||archer)?m.cloth:flesh);
    if(knight||spear||giant||mage) {
      const w=giant?.41:mage?.28:.29;
      loft([[-.10,w*.48,w*.49],[.04,w,w],[.24,w*.95,w*.94],
        [.35,w*.79,w*.78]],giant?(side?m.cloth:m.stone):knight?m.steel:spear?m.brass:m.fold);
      if(!compact)loft([[.25,w*.97,w*.96],[.32,w*.92,w*.91]],m.gold);
    }
    joint++;
    const wrist=giant?.17:zombie?.123:.107;
    loft([[0,arm*.73,arm*.71],[.28,arm*.88,arm*.77,.025],
      [1,mage?.28:wrist,mage?.24:wrist*.94]],mage?m.cloth:flesh);
    if(!compact||knight||giant)loft([[.36,thick*.93,thick*.96],[.46,thick,thick],
      [.86,thick*.86,thick*.90]],mage?m.gold:knight?m.steel:giant?m.brass:m.hide,6);
    joint++;
    const grips=(!zombie&&!side)||(spear&&side)||(archer&&side);
    if(zombie) {
      // Wide palm, bent knuckles and a thumb offset toward the inside of the wrist.
      oval(.072,0,.046,.222,.202,.171,flesh,compact?6:8);
      if(!compact)for(const digit of [-1,0,1]) {
        const y=digit*.121, tip=.411-Math.abs(digit)*.037;
        softDigit([[.11,y*.86,.063,.074,.079],[.23,y,.066,.076,.088],
          [tip-.057,y*1.09,.005,.067,.074],[tip,y*1.03,-.028,.057,.057]],flesh);
      }
      if(compact)oval(.234,0,.016,.147,.161,.121,flesh,6);
      else softDigit([[.015,-s*.12,.079,.079,.072],[.098,-s*.225,.079,.084,.081],
        [.208,-s*.262,.014,.069,.067],[.258,-s*.240,-.036,.050,.041]],flesh);
    }else if(grips)grippingHand(giant?1.30:1,knight?m.iron:flesh,s,archer&&!side);
    else oval(.025,0,.01,giant?.25:.15,giant?.19:.12,giant?.17:.095,knight?m.iron:flesh,compact?5:7);
    if(!zombie&&!grips&&!knight) {
      for(const finger of (compact?[0]:[-1.5,-.5,.5,1.5])) {
        const y=finger*.061,length=.24-Math.abs(finger)*.022;
        rod([.10,y,.013],[length,y*1.07,-.025],.033,flesh,.027,4);
        if(!compact)rod([length,y*1.07,-.025],[length+.045,y*1.03,-.075],.027,flesh,.020,4);
      }
      rod([.025,s*.085,.015],[.12,s*.19,-.015],.045,flesh,.030,4);
    }
    if(mage&&side&&!compact)oval(.17,.02,.12,.074,.069,.073,m.ember,6);
  }
  joint=j.hips;
  if(mage) {
    loft([[-1.00,.49,.67,-.08,0,m.gold],[-.92,.50,.68,-.08,0,m.fold],
      [-.59,.47,.60,-.05,0,m.cloth],[.16,.31,.42,0,0]],m.cloth);
    panel([[.22,-.16,.12],[.24,.16,.12],[.45,.13,-.90],[.50,0,-1.03],[.45,-.13,-.90]],m.fold);
    if(!compact)strap([.37,0,-.40],[.50,0,-.92],.025,m.gold);
  }else{
    loft([[giant?-.55:-.29,.32,giant?.55:.45,-.04],[.12,.31,giant?.56:.43]],
      giant?m.hide:(knight||zombie)?m.fold:m.cloth);
    if(giant||knight||spear)panel([[.27,-.23,.04],[.28,.23,.04],[.30,.20,-.48],
      [.27,0,giant?-.75:-.63],[.30,-.20,-.48]],m.cloth);
  }
  joint=j.chest;
  loft([[-.02,.28,shoulder*.65],[.32,.32,shoulder*.77],
    [.78,giant?.52:.40,shoulder],[.99,giant?.49:.33,shoulder*.95],
    [1.11,.20,shoulder*.55]],zombie?m.fold:giant?m.moss:knight?m.iron:spear?m.brass:archer?m.hide:m.cloth);
  loft([[.02,.31,shoulder*.75],[.16,.32,shoulder*.76]],m.leather);
  if(!compact&&zombie)panel([[.345,-.113,.165],[.351,.109,.165],
    [.351,.102,.045],[.351,-.102,.045]],m.hide);
  else if(!compact)oval(.30,0,.10,.060,.12,.085,m.gold,6);
  if(knight||spear){
    loft([[.38,.34,shoulder*.83],[.72,.43,shoulder*1.01],[.94,.36,shoulder*.94]],
      knight?m.steel:m.brass);
    panel([[.34,-.245,.93],[.35,.245,.93],[.44,.20,.71],[.40,0,.43],[.44,-.20,.71]],m.cloth);
    if(!compact)diamond([.44,0,.58],[.45,0,.86],.074,m.gold,m.bone);
  } else if(zombie) {
    for(const sign of [-1,1]) {
      // Shoulder flap folds over the forward-facing vest panel.
      panel([[.12,sign*.53,.91],[.24,sign*.39,1.061],[.33,sign*.173,1.02],
        [.413,sign*.119,.73],[.389,sign*.159,.588],[.355,sign*.244,.668],
        [.316,sign*.385,.598],[.311,sign*.51,.736]],m.fold);
      panel([[.311,sign*.51,.736],[.359,sign*.189,.562],[.365,sign*.117,.415],
        [.333,sign*.250,.327],[.327,sign*.307,.268],[.315,sign*.388,.304],
        [.262,sign*.449,.513]],m.cloth);
      panel([[.236,sign*.498,.88],[.312,sign*.515,.735],[.209,sign*.611,.68],
        [.11,sign*.599,.771]],m.fold);
    }
    panel([[.352,-.151,1.006],[.365,.137,1.012],[.421,.093,.852],[.428,.005,.743],
      [.413,-.071,.848]],flesh);
    for(const side of [-1,1]) {
      joint=j.hips;
      panel([[.327,side*.057,.027],[.303,side*.348,.010],[.307,side*.362,-.274],
        [.305,side*.281,-.233],[.321,side*.202,-.394],[.320,side*.118,-.294],
        [.337,side*.072,-.348]],m.fold);
      joint=j.chest;
    }
    if(!compact) {
      // Ragged tear in the blue/red vest, large enough to read at the usual camera.
      panel([[.407,.234,.653],[.425,.167,.680],[.426,.116,.593],
        [.396,.152,.511],[.385,.235,.531],[.396,.206,.567]],flesh);
      panel([[.326,-.28,.404],[.371,-.106,.371],[.328,-.14,.227],
        [.352,-.052,.235],[.307,-.182,-.103],[.249,-.329,.106]],m.cloth);
    }
  } else if(giant||archer) {
    strap([giant?.33:.29,-shoulder*.79,.94],[giant?.49:.39,-.05,.68],.118,giant?m.cloth:m.fold);
    strap([giant?.49:.39,-.05,.68],[.24,shoulder*.62,.18],.125,giant?m.cloth:m.fold);
    if(!compact)oval(giant?.49:.40,-.03,.67,.07,.12,.13,m.gold,6);
  }
  if(knight||mage||archer)cape(FIGURE_CAPE_LENGTH[kind],shoulder*.86);
  if(mage||archer) {
    joint=j.chest;
    loft([[.82,.38,shoulder*1.08,0,0,m.piping],[.87,.40,shoulder*1.10,0,0,m.fold],
      [1.07,.34,shoulder*.84],[1.16,.27,.34]],m.cloth);
    if(!compact)diamond([.39,0,.77],[.34,0,1.04],.115,m.gold,m.ember);
  }
  if(archer) {
    joint=j.chest;
    const bottom=[-.38,-.36,.14], top=[-.35,.38,1.20];
    rod(bottom,top,.165,m.leather,.20);
    rod([-.35,.31,1.11],top,.202,m.brass,.207);
    for(let q=0;q<(compact?1:3);q++) {
      const y=.31+q*.069, z=1.40+q%2*.10;
      rod([-.35,y-.15,1.12],[-.39,y+.10,z],.027,m.wood);
      diamond([-.39,y,z-.11],[-.40,y+.12,z+.17],.072,m.bone,m.piping);
    }
  }

  joint=j.head;
  if(zombie) {
    // Round, low-set head. Build the expression against its actual faceted surface
    // rather than placing flat pieces in front of the face.
    const headStart=vertices.length;
    // Low, square jaw and full cheeks under a broad brow, with a tucked temple.
    // Baked front profiles also place the eyelids and lips on the sculpt itself.
    const crown=[[-.105,.304,.386,.161,.078],[-.050,.419,.478,.169,.052],
      [.060,.438,.506,.146,.015],[.174,.444,.544,.104,.019],[.283,.465,.578,.061,.088],
      [.400,.479,.572,.033,-.031],[.548,.498,.597,.010,-.004],
      [.704,.433,.550,-.026,.015],[.832,.346,.458,-.056,.013],
      [.919,.216,.321,-.070,0],[.948,.105,.147,-.078,0]];
    const skullSides=compact?9:12;
    const rings=crown.map(([z,rx,ry,cx,cheek])=>Array.from({length:skullSides},(_,i)=>{
      const theta=(i+.5)*TAU/skullSides,c=Math.cos(theta),d=Math.sin(theta);
      const cheekPlane=Math.max(0,1-Math.abs(Math.abs(d)-.54)/.51);
      const fore=c>0 ? Math.pow(c,.78) : c;
      return [cx+rx*fore+cheek*cheekPlane*Math.max(0,c),ry*d,z];
    }));
    for(let h=1;h<rings.length;h++)for(let i=0;i<skullSides;i++){
      const n=(i+1)%skullSides,lo=rings[h-1],hi=rings[h];
      face([lo[i],lo[n],hi[n],hi[i]],flesh);
    }
    face([...rings[0]].reverse(),flesh);face(rings.at(-1),flesh);
    softenPlanes(headStart,.36);
    function headFront(y,z) {
      let r=crown.findIndex(row=>row[0]>=z);
      if(r<1)r=r===0?1:crown.length-1;
      const lo=rings[r-1],hi=rings[r];
      const t=Math.max(0,Math.min(1,(z-lo[0][2])/(hi[0][2]-lo[0][2])));
      const mix=(a,b)=>a+(b-a)*t;
      let out=-Infinity;
      for(let i=0;i<skullSides;i++){
        const n=(i+1)%skullSides;
        const yl=mix(lo[i][1],hi[i][1]),yr=mix(lo[n][1],hi[n][1]);
        if(y<Math.min(yl,yr)-1e-8||y>Math.max(yl,yr)+1e-8)continue;
        const u=Math.abs(yr-yl)<1e-8?.5:(y-yl)/(yr-yl);
        out=Math.max(out,mix(lo[i][0],hi[i][0])*(1-u)+mix(lo[n][0],hi[n][0])*u);
      }
      return Number.isFinite(out)?out:crown[r][3];
    }
    const onHead=([y,z,lift])=>[headFront(y,z)+lift,y,z];
    const patch=(points,paint)=>panel(points.map(onHead),paint);
    function eye(y,z,width,height,slant) {
      const count=compact?7:10;
      const ring=(size,lift)=>Array.from({length:count},(_,i)=>{
        const theta=i*TAU/count;
        return onHead([y+Math.cos(theta)*width*size,z+(Math.sin(theta)*height+Math.cos(theta)*slant)*size,lift]);
      });
      const outer=ring(1.16,.015),rim=ring(.93,.038),iris=ring(.77,.075);
      const center=onHead([y,z,.107]);
      for(let i=0;i<count;i++){
        const j=(i+1)%count;
        panel([outer[i],outer[j],rim[j],rim[i]],i<count*.5?m.oliveDeep:m.oliveShade);
        panel([rim[i],rim[j],iris[j],iris[i]],m.eye);
        panel([iris[i],iris[j],center],m.eye);
      }
      oval(center[0]-.005,y-.014,z+.015,.023,width*.27,height*.40,m.ink,6);
    }
    eye(-.248,.429,.174,.144,-.018);
    eye(.264,.365,.125,.052,.022);
    // Bevel the perimeter of each eyebrow with separate lit top and shadowed front.
    function brow(sign,shape) {
      const top=shape.map(([y,z])=>onHead([sign*y,z,.020]));
      const lip=shape.map(([y,z],i)=>onHead([sign*y*.94+.008,z+(i<3?.004:-.012),i<3?.130:.095]));
      panel(lip,m.oliveShade);
      for(let i=0;i<shape.length;i++) {
        const n=(i+1)%shape.length;
        panel([top[i],top[n],lip[n],lip[i]],i<2?m.oliveDeep:flesh);
      }
    }
    brow(-1,[[.074,.487],[.219,.572],[.418,.541],[.441,.612],[.232,.687],[.091,.555]]);
    brow(1,[[.104,.386],[.251,.405],[.403,.442],[.415,.512],[.258,.481],[.115,.447]]);
    for(const side of [-1,1]) {
      // Outer cartilage rim, a folded lip and a recessed dark bowl, not a sphere.
      const rim=[[-.096,.445],[-.033,.513],[.068,.510],[.150,.445],
        [.160,.337],[.099,.254],[-.009,.261],[-.087,.327]];
      const ear=(scale,depth)=>rim.map(([x,z],i)=>[
        .029+(x-.029)*scale,side*(depth+(i<4?.015:0)),.382+(z-.382)*scale]);
      const base=ear(.84,.446),outer=ear(1.03,.598),lip=ear(.62,.620),bowl=ear(.47,.537);
      for(let i=0;i<rim.length;i++){
        const n=(i+1)%rim.length;
        panel([base[i],base[n],outer[n],outer[i]],i<3?flesh:m.oliveShade);
        panel([outer[i],outer[n],lip[n],lip[i]],flesh);
        panel([lip[i],lip[n],bowl[n],bowl[i]],i<3?m.oliveShade:m.oliveDeep);
      }
      panel(bowl,m.oliveDeep);
      if(!compact)patch([[side*.464,.351,.016],[side*.344,.284,.018],
        [side*.372,.231,.017],[side*.438,.267,.015]],m.oliveShade);
    }
    // A low broad nose, uneven grin and two blunt teeth, as in the C sheet.
    const noseX=headFront(0,.287);
    oval(noseX-.018,0,.288,.111,.121,.064,m.oliveShade,8);
    if(!compact)for(const side of [-1,1])oval(noseX+.070,side*.061,.257,.020,.031,.019,m.oliveDeep,5);
    patch([[-.282,.088,.027],[-.168,.212,.039],[-.054,.211,.046],[.080,.197,.044],
      [.226,.164,.035],[.267,.078,.025],[.165,.073,.031],[-.171,.068,.030]],m.oliveShade);
    patch([[-.243,.093,.048],[-.160,.178,.052],[-.061,.178,.058],[.086,.164,.058],
      [.201,.138,.051],[.226,.088,.046],[.154,.087,.049],[-.160,.083,.050]],m.ink);
    patch([[-.150,.174,.063],[-.071,.174,.069],[-.071,.111,.069],[-.146,.110,.063]],m.bone);
    patch([[.057,.095,.066],[.133,.094,.060],[.131,.144,.061],[.057,.149,.066]],m.bone);
    // Raise the expression toward the overhead camera, without moving the rig/cues.
    const pitch=.10,c=Math.cos(pitch),d=Math.sin(pitch);
    for(let i=headStart;i<vertices.length;i+=8){
      const x=vertices[i]-.020,z=vertices[i+2]-.42;
      vertices[i]=.020+c*x-d*z;
      vertices[i+2]=.42+d*x+c*z;
      const nx=vertices[i+3],nz=vertices[i+5];
      vertices[i+3]=c*nx-d*nz;vertices[i+5]=d*nx+c*nz;
    }
  }else{
    const faceSize=giant?1.19:1;
    const w=.35*faceSize;
    loft([[-.07,.19,w*.69,.06],[.025,.275,w*.89,.07],[.10,.33,w,.07],
      [.29,.356,w*1.07,.052],[.43,.342,w*1.06,.030],
      [.64,.28,w*.94],[.74,.20,w*.66,-.02]],flesh);
    if(!knight) {
      oval(.365,0,.28,.13,.102,.13,giant?m.pale:m.skin,6);
      for(let side of [-1,1]) {
        panel([[.394,side*w*.18,.421],[.309,side*w*.79,.449],
          [.301,side*w*.80,.392],[.389,side*w*.22,.366]],m.ink);
        if(giant&&!compact)oval(.354,side*w*.50,.40,.026,.033,.023,m.gold,5);
        if(!compact)strap([.34,side*w*.21,.47],[.30,side*w*.89,.52],giant?.076:.043,giant?m.moss:m.shade);
        if(!compact&&!giant) {
          oval(.361,side*w*.49,.405,.030,.054,.027,m.bone,6);
          oval(.389,side*w*.48,.407,.013,.022,.022,m.ink,5);
          panel([[.330,side*w*.67,.33],[.345,side*w*.35,.25],[.295,side*w*.87,.21]],m.shade);
        }
        if(!compact&&(spear||giant))oval(.012,side*(w+.025),.34,.11,.072,.143,flesh,6);
      }
      if(!compact&&!giant) {
        panel([[.353,-.047,.43],[.353,.047,.43],[.493,.042,.265],[.493,-.042,.265]],m.skin);
        strap([.355,-.095,.13],[.365,.095,.13],.019,m.shade);
        oval(.300,0,.055,.060,.135,.054,m.skin,7);
      }
    }
  }
  if(knight) {
    loft([[.12,.37,.40,.02,0,m.iron],[.23,.39,.42,.02,0,m.steel],
      [.60,.42,.44,0,0,m.steel],[.81,.28,.32,-.02,0],[.88,.13,.18,-.05]],m.steel);
    loft([[.39,.407,.44,.013],[.49,.425,.45,.012]],m.ink);
    diamond([.42,0,.16],[.44,0,.56],.070,m.silver,m.steel);
    loft([[.60,.42,.44],[.67,.40,.43]],m.brass);
    loft([[.80,.21,.105,-.05],[.99,.36,.13,-.12],[1.12,.27,.105,-.26],[1.16,.11,.05,-.38]],m.cloth,7);
    if(!compact)rod([.20,0,.77],[-.21,0,1.03],.045,m.piping,.075);
    if(!compact)for(const side of [-1,1]) {
      panel([[.31,side*.29,.37],[.17,side*.40,.37],[.15,side*.36,.10],[.34,side*.21,.08]],m.steel);
      oval(.245,side*.365,.28,.039,.025,.035,m.gold,5);
      for(let vent=0;vent<3;vent++)strap([.364,side*(.13+vent*.058),.19],[.367,side*(.13+vent*.058),.29],.014,m.ink);
    }
  } else if(spear) {
    loft([[.47,.39,.39],[.57,.43,.44,0,0,m.gold],[.62,.41,.41,0,0,m.brass],
      [.82,.21,.25,-.02],[.89,.11,.15,-.02]],m.brass);
    for(const side of [-1,1])panel([[.25,side*.33,.56],[-.18,side*.35,.55],
      [-.16,side*.36,.12],[.18,side*.34,.03],[.28,side*.32,.26]],m.brass);
    loft([[.79,.15,.07,-.05],[.95,.27,.10,-.09],[1.03,.18,.07,-.20]],m.fold,6);
  } else if(archer||mage) {
    // The open hood is constructed around the face, leaving a dark rim.
    loft([[.37,.33,.42,-.09],[.66,.42,.44,-.10],[.83,.27,.33,-.18],
      [.91,.11,.17,-.28]],m.fold);
    for(const side of [-1,1])panel([[.31,side*.22,.67],[.14,side*.39,.67],
      [-.16,side*.41,.43],[-.10,side*.38,.03],[.26,side*.30,.09],[.34,side*.29,.39]],m.cloth);
    if(mage) {
      loft([[.60,.53,.57,-.04,0,m.gold],[.65,.55,.59,-.05,0,m.fold],
        [.72,.37,.42,-.07,0,m.cloth],[.80,.35,.38,-.08,0,m.gold],
        [.85,.32,.35,-.09,0,m.cloth],[1.07,.21,.22,-.15],[1.29,.10,.11,-.26],
        [1.34,.025,.035,-.42]],m.cloth);
      diamond([.31,0,-.19],[.35,0,.23],.16,m.bone,m.silver);
    } else if(!compact) {
      strap([.28,-.27,.67],[.34,0,.72],.033,m.piping);
      strap([.34,0,.72],[.28,.27,.67],.033,m.piping);
    }
  } else if(giant) {
    loft([[.49,.39,.49,0,0,m.fold],[.54,.40,.50,0,0,m.cloth],
      [.66,.38,.48,0,0,m.piping],[.69,.35,.44]],m.cloth);
    panel([[-.27,.23,.62],[-.34,.04,.59],[-.47,.20,.15],[-.44,.33,.31]],m.cloth);
    oval(.39,0,.10,.17,.30,.16,m.moss);
    for(const side of [-1,1]){
      rod([.42,side*.23,.06],[.48,side*.27,.29],.077,m.bone,.012);
      diamond([-.04,side*.37,.25],[-.13,side*.66,.51],.13,m.pale,m.moss);
    }
  } else {
    oval(.31,0,.085,.11,.22,.066,m.ink);
    if(!compact) {
      for(const s of [-1,1])rod([.404,s*.11,.14],[.42,s*.11,.06],.040,m.bone,.018,4);
      loft([[.59,.26,.32,-.09],[.71,.23,.23,-.13],[.78,.09,.12,-.19]],m.moss);
    }
  }

  joint=j.weapon;
  if(knight) {
    rod([-.28,0,0],[.26,0,0],.078,m.leather);
    oval(-.29,0,0,.11,.11,.11,m.gold,6);
    rod([.23,-.29,.02],[.23,.29,.02],.065,m.gold,.065,5);
    const back=[.26,0,0], tip=[1.98,0,.025], a=[.43,-.155,0], b=[.43,.155,0], ridge=[.56,0,.075];
    face([back,a,ridge],m.steel);face([back,ridge,b],m.silver);
    face([a,tip,ridge],m.steel);face([ridge,tip,b],m.silver);
    face([b,tip,a],m.steel);
    joint=j.leftHand;
    // Raised central boss and a bevelled kite-shaped rim.
    const outline=[[-.44,.55],[0,.70],[.42,.53],[.46,.09],[.30,-.34],[0,-.72],[-.34,-.32],[-.46,.05]];
    const ring=(x,scale)=>outline.map(([y,z])=>[x-y*.23,y*scale,z*scale]);
    const backRing=ring(.04,1), edge=ring(.19,1), field=ring(.24,.84);
    face(backRing,m.leather);
    for(let i=0;i<edge.length;i++){
      const q=(i+1)%edge.length;
      face([backRing[i],backRing[q],edge[q],edge[i]],m.iron);
      face([edge[i],edge[q],field[q],field[i]],m.gold);
      face([field[i],field[q],[.34,0,.02]],i<4?m.cloth:m.fold);
    }
    diamond([.37,0,-.26],[.35,0,.37],.105,m.gold,m.bone);
  } else if(spear) {
    rod([-.95,0,0],[2.69,0,0],.064,m.wood,.057);
    rod([2.55,0,0],[2.78,0,0],.092,m.gold);
    diamond([2.65,0,0],[3.38,0,0],.14,m.silver,m.steel);
    if(!compact)rod([-.95,0,0],[-.77,0,0],.084,m.brass);
    joint=j.pennant;
    panel([[0,0,0],[-.40,0,0],[-.64,.025,-.44],[-.24,.015,-.32],[.03,0,-.23]],m.cloth);
    if(!compact)strap([.03,0,-.23],[-.24,.015,-.32],.016,m.piping);
  } else if(archer) {
    rod([0,.065,-.17],[0,-.065,.17],.104,m.fold,.104,6);
    for(let side=0;side<2;side++) {
      const s=side?-1:1,tip=FIGURE_BOW_TIPS[side];
      const mid=[-.06,-s*.20,s*.61], bend=[-.30,-s*.32,s*.91];
      rod([0,0,0],mid,.095,m.wood,.074);rod(mid,bend,.075,m.hide,.056);
      rod(bend,tip,.058,m.gold,.032);
      joint=side?j.stringBottom:j.stringTop;
      rod([0,0,0],[0,0,1],.020,m.bone,.020,3);
      joint=j.weapon;
    }
    joint=j.arrow;
    rod([0,0,0],[1.26,0,0],.026,m.wood,.026,4);
    diamond([1.19,0,0],[1.43,0,0],.080,m.silver,m.steel);
    if(!compact)diamond([0,0,0],[.22,0,0],.075,m.bone,m.piping);
  } else if(giant) {
    rod([-.38,0,0],[1.62,0,0],.118,m.wood,.161);
    rod([-.33,0,0],[-.19,0,0],.15,m.brass);
    loft([[-.53,.35,.30,1.49,0,m.stone],[-.42,.52,.42,1.48,0,m.stone],
      [-.16,.52,.42,1.48,0,m.brass],[-.10,.53,.43,1.48,0,m.cloth],
      [.09,.53,.43,1.48,0,m.brass],[.15,.52,.42,1.48,0,m.stone],[.36,.51,.41,1.47,0,m.iron],[.49,.39,.32,1.47]],m.stone,6);
    if(!compact)diamond([1.93,0,-.23],[1.95,0,.22],.101,m.gold,m.brass);
  } else if(mage) {
    rod([-.98,0,0],[1.38,0,0],.084,m.wood,.102);
    rod([1.19,0,0],[1.40,0,0],.13,m.gold);
    for(const side of [-1,1]){
      rod([1.34,0,0],[1.57,side*.19,0],.087,m.brass,.061);
      rod([1.57,side*.19,0],[1.83,side*.17,0],.064,m.gold,.021);
    }
    diamond([1.44,0,0],[2.01,0,.02],.188,m.ember,m.light);
  }
  return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
}
