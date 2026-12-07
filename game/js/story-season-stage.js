'use strict';

// Human-scale sets for the remaining Gate of Dawn episodes. Every performing
// mark uses the same metre coordinates as the screenplay, with open foreground
// camera lanes and real clearance around the working table and ferry seats.
const GATE_SEASON_MATERIALS=Object.freeze({
  wood:'#785744',edge:'#b49770',grain:'#5d4438',plaster:'#d5c4a2',stone:'#929b86',
  floor:'#b7ac8d',indigo:'#496580',cloth:'#d9c69c',water:'#527b83',iron:'#56625e'
});
const GATE_SEASON_SET_TYPES=Object.freeze(['market','dyehouse','workshop','granary','riverbank','ferry','mill','gate','ward']);

function gateSeasonLathe(mesh,x,y,z,rings,colour,segments=20){
  for(let row=0;row<rings.length-1;row++)for(let i=0;i<segments;i++){
    const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;
    const [r0,h0]=rings[row],[r1,h1]=rings[row+1];
    const p=(r,h,t)=>[x+Math.cos(t)*r,y+Math.sin(t)*r,z+h];
    mesh.quad(p(r0,h0,a),p(r0,h0,b),p(r1,h1,b),p(r1,h1,a),Array.isArray(colour)?colour[row%colour.length]:colour);
  }
}
function gateSeasonPlanks(mesh,x,y,z,w,d,colour=GATE_SEASON_MATERIALS.wood){
  const n=Math.ceil(d/.28),step=d/n;
  for(let i=0;i<n;i++){
    const yy=y-d/2+(i+.5)*step;
    mesh.box(x,yy,z,w,step-.008,.045,i%4===0?'#94775b':colour);
    if(w>.7)for(const side of [-1,1])mesh.cylinder([x+side*(w/2-.11),yy,z+.046],[x+side*(w/2-.11),yy,z+.049],.013,'#53493e',6);
  }
}
function gateSeasonPost(mesh,x,y,h=3.35){
  mesh.box(x,y,0,.27,.27,.17,'#8d9483');
  mesh.box(x,y,.17,.17,.17,h-.17,'#74543f');
  mesh.box(x,y,h-.2,.25,.25,.075,'#af9068');
}
function gateSeasonWindow(mesh,x,y,z=1.0,w=1.3,h=1.8){
  mesh.box(x,y,z,w,.10,h,'#65817c');
  mesh.box(x,y-.062,z+.07,w-.15,.018,h-.14,'#92afa4');
  for(const dx of [-w/2,0,w/2])mesh.box(x+dx,y-.10,z,.065,.10,h,'#6d5843');
  for(const zz of [z,z+h*.52,z+h])mesh.box(x,y-.10,zz,w+.12,.13,.065,'#7c644b');
  mesh.box(x,y-.13,z-.08,w+.25,.30,.10,'#ae9874');
}
function gateSeasonBackRoom(mesh,type){
  const m=GATE_SEASON_MATERIALS;
  storyStageFloor(mesh,0,3,18,20,-.02,m.floor);
  // An open foreground is the camera side of this set, never a visible wall
  // that is selectively hidden as the lens moves.
  mesh.box(0,7.8,0,12,.24,3.8,m.plaster);
  for(const side of [-1,1]){
    mesh.box(side*6,5.6,0,.24,4.6,3.8,'#c6b492');
    gateSeasonWindow(mesh,side*3.75,7.62,1.15,1.65,1.7);
    for(const y of [3.4,5.6,7.7])gateSeasonPost(mesh,side*5.8,y,3.7);
  }
  mesh.box(0,7.64,.06,12,.12,.17,'#92775b');
  for(const y of [4.1,6.1,7.65])mesh.box(0,y,3.6,12,.22,.22,'#78533d');
  mesh.box(0,7.63,.12,1.75,.11,2.65,'#6c5844');
  for(let i=0;i<6;i++)mesh.box(-.72+i*.29,7.55,.17,.018,.035,2.54,'#b29a72');
  mesh.ellipsoid(.56,7.48,1.35,.055,.036,.055,'#ccb276',10);
  for(let i=0;i<9;i++)for(let j=0;j<7;j++){
    const x=-5.4+i*1.34+(j%2)*.12,y=.3+j*1.02;
    mesh.box(x,y,-.014,1.29,.97,.018,(i+j)%4===0?'#c1b697':'#b9ae90');
  }
  if(type==='workshop'){
    for(const x of [-4.85,4.85]){
      mesh.box(x,6.1,.1,1.0,2.2,.69,'#785944');
      gateSeasonPlanks(mesh,x,6.1,.79,1.12,2.3);
      for(let k=0;k<5;k++)mesh.cylinder([x-.25,5.25+k*.34,.84],[x+.34,5.25+k*.34,.84],.034,'#b9a780',8);
    }
    // A frame, pulley and spare gate teeth explain the engineer's workshop.
    for(let i=0;i<5;i++)mesh.box(-2.25+i*.34,7.39,1.65,.12,.15,.78,'#66756b');
    mesh.cylinder([2.05,7.30,2.4],[2.05,7.30,1.72],.025,m.edge,8);
    mesh.cylinder([1.89,7.31,2.35],[2.22,7.31,2.35],.18,m.wood,16);
  }
  if(type==='granary'||type==='mill'){
    for(const side of [-1,1])for(let row=0;row<2;row++){
      const x=side*4.65,y=5.45+row*1.35;
      gateSeasonPlanks(mesh,x,y,.02,1.3,1.0);
      for(let bag=0;bag<3;bag++)storyStageSack(mesh,x+(bag%2-.5)*.42,y+(bag===2?.25:-.18),.08+(bag===2?.48:0),.74);
    }
    if(type==='mill'){
      gateSeasonLathe(mesh,-4.55,3.15,.06,[[.76,0],[.78,.18],[.7,.35]],['#898a76','#a4a18a']);
      mesh.cylinder([-4.55,3.15,.30],[-4.55,3.15,2.4],.12,m.wood,12);
      mesh.cylinder([-4.55,3.15,1.33],[-3.8,3.15,1.33],.07,m.wood,10);
      mesh.box(4.7,3.6,.18,.86,1.36,.35,'#8b694b');
    }
  }
  if(type==='ward'){
    for(const side of [-1,1]){
      const x=side*4.65;
      for(const dx of [-.53,.53])for(const y of [4.65,6.75])mesh.box(x+dx,y,0,.09,.09,.65,m.wood);
      mesh.box(x,5.7,.5,1.22,2.5,.13,'#897558');
      mesh.box(x,5.7,.63,1.16,2.4,.11,'#e1dbc1');
      mesh.box(x,5.35,.75,1.14,1.45,.025,'#9bafa2');
      mesh.ellipsoid(x,6.52,.8,.45,.27,.08,'#e9e2c9',14);
      mesh.box(x,6.9,.65,1.25,.10,.6,m.wood);
    }
    mesh.box(0,7.3,.13,1.65,.48,.65,'#8c7457');
    storyStageBowl(mesh,-.40,7.3,.79,.24,.18,'#91aaa1');
    mesh.box(.36,7.3,.79,.52,.31,.08,'#ded7ba');
  }
}
function gateSeasonStall(mesh,x,y,trade,colour){
  for(const side of [-1,1])gateSeasonPost(mesh,x+side*1.55,y,2.7);
  mesh.box(x,y,2.58,3.4,.14,.16,'#816248');
  for(let i=0;i<8;i++){
    const x0=x-1.7+i*.425,x1=x0+.425;
    mesh.quad([x0,y+.6,2.83],[x1,y+.6,2.83],[x1,y-1.25,2.5],[x0,y-1.25,2.5],i%2?colour:'#d5c49c');
    mesh.quad([x0,y-1.25,2.5],[x1,y-1.25,2.5],[x1,y-1.25,2.35],[x0,y-1.25,2.35],i%2?colour:'#d5c49c');
  }
  mesh.box(x,y-.2,.12,2.8,1.1,.65,'#745441');
  gateSeasonPlanks(mesh,x,y-.2,.77,3,1.23,'#a68a66');
  if(trade==='pottery')for(let i=0;i<6;i++){
    const px=x-1.1+i*.42;
    storyStageBowl(mesh,px,y-.13,.82,.17,.15,i%2?'#6b9291':'#b47b54');
    if(i%2)gateSeasonLathe(mesh,px,y+.1,.82,[[.1,0],[.19,.22],[.12,.36],[.09,.39]],'#b88b63',16);
  }
  if(trade==='bread')for(let i=0;i<7;i++)mesh.ellipsoid(x-1.06+i*.35,y-.25,.91,.16,.11,.09,i%3?'#c5a15b':'#e0be78',12);
  if(trade==='cloth')for(let i=0;i<5;i++)mesh.box(x-.95+i*.45,y-.15,.82,.38,.65,.09,'#'+['577d83','87719a','c8aa77','b57566','6e8a72'][i]);
}
function gateSeasonWater(mesh,time,river=false,waterLevel=0){
  const waterY=river?9.4:3.5,z=(river?-.14:-.10)+filmClamp(Number(waterLevel)||0,-.3,.3)*.25;
  storyStageFloor(mesh,0,waterY,76,river?15:58,z,'#5b8086');
  // Broken highlights travel across the water; their elevation stays above
  // its single surface and below both the dock and the hull.
  for(let k=0;k<34;k++){
    const x=((k*3.71+time*.14)%40)-20,y=river?7.1+(k%9)*.66:-9+(k%17)*1.3;
    const zz=z+.009+.002*Math.sin(time*.75+k);
    mesh.quad([x,y,zz],[x+.32+(k%4)*.19,y,zz],[x+.27+(k%4)*.19,y+.025,zz],[x-.07,y+.025,zz],k%2?'#87a5a6':'#6c9298');
  }
}
function gateSeasonBoat(mesh){
  const outline=[[-1.22,.25],[-2.05,1.4],[-2.12,5.6],[-1.25,7.05],[0,7.6],[1.25,7.05],[2.12,5.6],[2.05,1.4],[1.22,.25]];
  for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length,[x0,y0]=outline[i],[x1,y1]=outline[j];
    mesh.quad([x0*.68,y0,-.44],[x1*.68,y1,-.44],[x1,y1,.64],[x0,y0,.64],i%2?'#795944':'#86654b');
    mesh.quad([x0,y0,.64],[x1,y1,.64],[x1*.95,y1,.64],[x0*.95,y0,.64],'#b6966b');
    mesh.quad([x0*.95,y0,.64],[x1*.95,y1,.64],[x1*.81,y1,.17],[x0*.81,y0,.17],'#6d5140');
    mesh.cylinder([x0,y0,.66],[x1,y1,.66],.045,'#c1a17a',10);
  }
  // Each cross-plank follows the tapered inner hull; a rectangular deck
  // would cut through the bow and stern with visible floating corners.
  for(let row=0;row<22;row++){
    const y=.61+row*.275;
    const front=Math.min(1,(y-.25)/1.15),back=Math.min(1,(7.6-y)/2.0);
    const half=Math.min(1.625,(1.22+.83*front)*.79,2.12*back*.79);
    mesh.box(0,y,.135,half*2,.266,.045,row%4?'#997d58':'#a18965');
  }
  // Side seats leave a clear central lane wide enough for a stretcher.
  for(const side of [-1,1]){
    gateSeasonPlanks(mesh,side*1.66,3.6,.52,.30,2.1,'#b09974');
    for(const y of [2.65,4.55])mesh.box(side*1.66,y,.18,.12,.16,.34,'#6a5040');
    mesh.box(side*2.05,2.1,.63,.14,.26,.14,'#58483a');
  }
  mesh.box(0,6.9,.20,.14,.15,.64,'#6d5542');
}
// Additions sit on the same bank, jetty and gate road seen in the premiere.
// Floors, skyline, city walls, market stalls and the original dye shed come
// from the shared city buffer. Only this extension needs a second static mesh.
function buildGateCityDistrict(mesh){
  const {x,y,pierX}=FILM_DYER_YARD;
  // Receiving wharf, flush with the old jetty, and the raised finishing veranda.
  const platforms=[[pierX-4.2,-42.65,6.78,4.8,.265],[x+8.5,y+.2,9.2,6.9,.23]];
  for(const [cx,cy,w,d,top] of platforms){
    for(const dx of [-w/2+.18,0,w/2-.18])for(const dy of [-d/2+.18,d/2-.18])
      mesh.box(cx+dx,cy+dy,-.84,.20,.23,top+.84,'#655343');
    mesh.box(cx,cy,top-.16,w,d,.11,'#795e48');
    const n=Math.ceil(d/.32);
    for(let j=0;j<n;j++)mesh.box(cx,cy-d/2+(j+.5)*d/n,top-.05,w,d/n-.012,.05,j%3?'#a38160':'#b39470');
  }
  // The western head of the wharf meets the working bank by two low steps.
  for(let j=0;j<2;j++)mesh.box(pierX-4.2,-45.22-j*.30,.005,2.7,.31,.17-j*.08,'#aa9470');
  for(const px of [pierX-7.4,pierX-1.0]){
    mesh.cylinder([px,-40.45,-.85],[px,-40.45,1.1],.12,'#69553f',8);
    for(const z of [.89,.96])mesh.cylinder([px,-40.45,z],[px,-40.45,z+.05],.145,'#b99b6c',8);
  }
  // A worn gravel walk follows the quay. Slabs, dye stains and the piles
  // mark the change from earth to the flood line, also visible in portrait.
  storyStageFloor(mesh,x-3,y-4.2,32,2.2,.036,'#a48c6b');
  for(let i=0;i<16;i++){
    const px=x-17+i*1.68,py=y-4.2+.3*Math.sin(i*1.8);
    mesh.box(px,py,.038,1.08+i%3*.12,.64,.035,i%3?'#bcab8c':'#ada58b',Math.sin(i)*.12);
  }
  for(const [px,py] of [[12,-48],[13,-47],[37,-46.7]]){
    for(let i=0;i<4;i++)mesh.ellipsoid(px+Math.sin(i*3.3)*.6,py+Math.cos(i*1.7)*.4,px>30?.236:.028,
      .16+i*.035,.11,.008,i%2?'#687575':'#596978',6);
  }
  for(const px of [8.5,10,14.4,28.5,30.4,39,41,43]){
    const py=-42.65+.6*Math.sin(px);
    for(let k=0;k<7;k++){
      const stem=px+Math.cos(k*2.2)*.4,base=py+Math.sin(k*1.6)*.24;
      mesh.tri([stem-.06,base,-.5],[stem+.07,base,-.5],[stem+.18*Math.sin(k),base+.10,.26+(k%3)*.14],k%2?'#7c8857':'#929c6a');
    }
  }
  // Cloth panels hang in folds from crossbars on either side of the walking lanes.
  for(const [left,back,length] of [[x-14,y-2.2,6.5],[x-11.6,y+3.0,3.1],[x+4.4,y-2.7,8.0]]){
    for(const dx of [0,length])gateSeasonPost(mesh,left+dx,back,2.84);
    mesh.cylinder([left-.15,back,2.76],[left+length+.15,back,2.76],.065,'#79583f',8);
    const count=Math.floor(length/1.35),step=length/count;
    for(let i=0;i<count;i++){
      const tint=['#3e6287','#8496ae','#57577e','#ab9986'][i%4],drop=1.12+i%3*.26;
      const edge=(u,v)=>[left+(i+.10+u*.8)*step,back+.09*Math.sin(u*11)+v*.09,2.74-v*drop];
      for(let fold=0;fold<6;fold++){
        const a=fold/6,b=(fold+1)/6;
        mesh.quad(edge(a,0),edge(b,0),edge(b,.88),edge(a,.88),tint);
        mesh.quad(edge(a,.88),edge(b,.88),edge(b,.93),edge(a,.93),'#cfba99');
        mesh.quad(edge(a,.93),edge(b,.93),edge(b,1),edge(a,1),tint);
      }
    }
  }
  // Dye baths, racks of wound yarn and a covered wash bench frame the veranda.
  for(const [px,py,base] of [[x-12.6,y+.3,0],[x-12.1,y+1.5,0],[x+12.1,y+1.35,.23],[x+11.9,y-.1,.23]]){
    gateSeasonLathe(mesh,px,py,base,[[.38,0],[.56,.14],[.62,.66],[.54,.72],[.49,.65]],['#816249','#aa8562','#725d50'],14);
    mesh.cylinder([px,py,base+.58],[px,py,base+.62],.50,'#435c80',14);
  }
  for(const px of [x+4.4,x+12.7])for(const py of [y-2.7,y+2.9])gateSeasonPost(mesh,px,py,3.65);
  for(const py of [y-2.7,y+2.9])mesh.box(x+8.55,py,3.52,8.7,.20,.20,'#78573f');
  storyStageRoof(mesh,x+8.55,y+.1,3.72,9.6,6.5,1.1,'#82745e');
  for(const px of [x+4.8,x+5.23,x+5.66])
    mesh.cylinder([px,y-1.72,.98],[px,y-2.36,.98],.20,'#666c91',10);
  mesh.box(x+5.3,y-2.04,.23,1.8,1,.55,'#8b6b50');
  // Workers live above the high-water line. Alleys between their houses open
  // onto the drying yard, with reeds and garden trees returning at the edges.
  for(const [px,py,w,d,h,roof] of [[10,-56,5.4,4.4,3.3,'#966b50'],[18,-59,6.3,5.2,4.0,'#7f705a'],
    [27,-56,6.2,4.3,3.6,'#986d52'],[38,-57,7.1,5.6,4.4,'#7c8272'],[47,-48,5.7,4.7,3.5,'#99775d'],
    [51,-59,6.2,4.7,4.7,'#7c6e5e']]){
    storyStageHouse(mesh,px,py,w,d,h,roof);
    const front=py+d/2;
    mesh.box(px+w*.18,front+.065,.03,1.02,.13,2.08,'#79644e');
    mesh.box(px+w*.18,front+.21,.02,1.28,.47,.14,'#b29c79');
    const window=px-w*.24;
    mesh.box(window,front+.09,1.19,1.22,.16,.96,'#57706c');
    for(const z of [1.15,1.68,2.16])mesh.box(window,front+.2,z,1.34,.13,.07,'#8a7151');
    for(const dx of [-.63,0,.63])mesh.box(window+dx,front+.20,1.16,.07,.12,1.03,'#8a7151');
    for(const dx of [-.89,.89])mesh.box(window+dx,front+.12,1.18,.39,.10,.98,'#9b8260');
  }
  for(const [px,py,h] of [[8,-58,4.5],[15,-54,3.3],[22,-61,5.7],[36,-60,6.2],[42,-53,4.9],[45,-44,4.0],[55,-50,6]])
    storyStageTree(mesh,px,py,h,1);
  for(const [px,py] of [[14,-52],[21,-53],[29.8,-52],[42,-48]]){
    storyStageBarrel(mesh,px,py,0,.8);storyStageSack(mesh,px+.8,py-.2,0,.72);
  }
  for(const [px,py] of [[10.6,-50.3],[28.9,-53.5],[39.2,-52.2]]){
    storyStageBench(mesh,px,py);
    for(let i=0;i<3;i++)mesh.cylinder([px-.68+i*.5,py-.21,.84],[px-.68+i*.5,py+.21,.84],.18,
      ['#587483','#7d6b84','#a89570'][i],8);
  }
  buildGateMapRoom(mesh);
}
function buildGateMapRoom(mesh){
  // Built against the south rampart, with an open door towards the city.
  const x=32,y=-23.65;
  storyStageFloor(mesh,x,y,11,7.35,.035,'#ae9d81');
  const room={walls:[
    {along:'x',at:y-3.65,from:x-5.5,to:x+5.5,height:4.1,thickness:.22,openings:[]},
    {along:'x',at:y+3.65,from:x-5.5,to:x+5.5,height:4.1,thickness:.22,
      openings:[{from:x-4.65,to:x-.8,sill:0,top:3.25},{from:x+.5,to:x+4.55,sill:1.16,top:3.3}]},
    ...[-5.5,5.5].map(dx=>({along:'y',at:x+dx,from:y-3.65,to:y+3.65,height:4.1,thickness:.22,
      openings:[{from:y-1.7,to:y+1.5,sill:1.1,top:3.1}]}))
  ]};
  storyStageRoomWalls(mesh,room,'#d0b995','#80654a');
  storyStageRoof(mesh,x,y,4.1,11.9,8.1,1.5,'#806c57');
  for(const dx of [-3.8,0,3.8])mesh.box(x+dx,y,3.92,.22,7.5,.20,'#765940');
  // Rolled charts and gate fittings live on the rear wall, beside the open desk.
  for(const z of [.70,1.48,2.26]){
    mesh.box(x,y-3.30,z,8.75,.48,.10,'#937452');
    for(let i=0;i<6;i++){
      const px=x-3.55+i*1.13;
      mesh.cylinder([px-.35,y-3.28,z+.23],[px+.4,y-3.28,z+.23],.13,i%3?'#c7ae80':'#a48c6b',10);
      mesh.cylinder([px,y-3.28,z+.23],[px+.045,y-3.28,z+.23],.138,'#796453',10);
    }
  }
  for(let i=0;i<4;i++)mesh.box(x+5.21,y-1.25+i*.53,1.35,.12,.14,.78,'#59685e');
  for(const side of [-1,1])storyStageBarrel(mesh,x+side*4.8,y-2.6,0,.78);
}

function buildGateSeasonSet(mesh,type){
  if(!GATE_SEASON_SET_TYPES.includes(type))throw Error('Unknown Gate of Dawn set: '+type);
  const m=GATE_SEASON_MATERIALS;
  if(['workshop','granary','mill','ward'].includes(type)){gateSeasonBackRoom(mesh,type);return;}
  if(type==='ferry'){
    gateSeasonBoat(mesh);
    // Both banks remain in the distant background so the crossing has a
    // readable destination without scenery sliding beneath planted feet.
    storyStageFloor(mesh,0,21,90,15,-.12,'#71835f');
    for(let i=0;i<8;i++)storyStageTree(mesh,-19+i*5.5,18+(i%2)*3,4.2+(i%3)*.6,i%3);
    for(const side of [-1,1])storyStageHouse(mesh,side*14,22,5.3,4.1,3.8,'#90765b','#bcb69a');
    return;
  }
  storyStageFloor(mesh,0,0,55,type==='riverbank'?13.2:50,-.02,type==='riverbank'?'#a5a68a':m.floor);
  if(type==='market'){
    for(let row=0;row<8;row++)for(let col=0;col<10;col++)mesh.box(-6.3+col*1.4,-.5+row*.91,-.014,1.32,.84,.018,(row+col)%3?'#c2b79a':'#b8ad8d');
    gateSeasonStall(mesh,-4.9,6.8,'pottery','#8e6d54');
    gateSeasonStall(mesh,0,8.7,'cloth','#6d7f75');
    gateSeasonStall(mesh,4.9,6.8,'bread','#a38360');
    for(const side of [-1,1])storyStageHouse(mesh,side*8.5,13,6,4.6,4.1,'#9f7255','#d1bea0');
    storyStageHouse(mesh,0,15,7.4,4.8,5.1,'#6d837a','#d8c5a4');
  }else if(type==='dyehouse'){
    mesh.box(0,7.8,0,13,.24,3.3,'#b4a284');
    for(const x of [-5.6,-2.8,2.8,5.6])gateSeasonPost(mesh,x,7.5,3.4);
    gateSeasonWindow(mesh,0,7.62,1.3,1.5,1.4);
    storyStageRoof(mesh,0,8.3,3.35,14,3.8,1.3,'#6c7772');
    for(const side of [-1,1])for(let k=0;k<2;k++){
      const x=side*(4.1+k*.95),y=5.85;
      gateSeasonLathe(mesh,x,y,.0,[[.35,0],[.51,.10],[.55,.66],[.50,.74],[.44,.70],[.40,.16]],['#7c6751','#94816a']);
      storyStageFloor(mesh,x,y,.72,.72,.62,k?'#786c8c':'#385d79');
    }
    for(const x of [-5.4,5.4]){
      gateSeasonPost(mesh,x,3.6,2.7);gateSeasonPost(mesh,x,6.9,2.7);
      mesh.cylinder([x,3.6,2.65],[x,6.9,2.65],.025,'#c2af87',8);
    }
    storyStageFloor(mesh,0,12.8,40,6,-.18,'#5b8086');
  }else if(type==='riverbank'){
    // The dock is connected to firm ground; the water never fills its lane.
    gateSeasonPlanks(mesh,0,6.8,-.005,4.3,3.1,'#917354');
    for(const x of [-2.0,2.0])for(const y of [5.7,7.9])mesh.box(x,y,-.60,.16,.16,1.35,'#675340');
    for(const x of [-6,6])storyStageTree(mesh,x,5,4.4,x>0?1:2);
    storyStageFloor(mesh,0,19,90,6,-.08,'#738265');
    for(let i=0;i<7;i++)storyStageTree(mesh,-16+i*5.2,19+(i%2),3.3+i%3,i%3);
    for(const side of [-1,1])storyStageHouse(mesh,side*12,20,5,4,3.8,'#8b765a','#c4b493');
  }else if(type==='gate'){
    for(const side of [-1,1]){
      storyStageWall(mesh,side*11.5,9.6,14);
      storyStageTower(mesh,side*5.5,9.6,1.55,7.4);
      mesh.box(side*4.5,9.6,0,.85,1.4,5.1,'#abb399');
      mesh.box(side*4.62,10.42,.15,.12,.12,3.2,'#6c6552');
    }
    mesh.box(0,9.6,5.1,9.8,1.4,1.8,'#b3baa1');
    mesh.box(0,9.55,6.8,10.4,1.7,.23,'#d1c9a9');
    storyStageFloor(mesh,0,6.5,8.5,23,.005,'#c4baa0');
    for(let i=0;i<11;i++)mesh.box(-4.0+i*.8,9.6,4.6,.07,.1,.50,'#53625c');
    for(const x of [-7.1,7.1])storyStageBench(mesh,x,5.4);
  }
}

function drawGateSeasonTable(mesh,x,y,z,rotation=0){
  const c=Math.cos(rotation),s=Math.sin(rotation),p=(dx,dy,h)=>[x+dx*c-dy*s,y+dx*s+dy*c,z+h];
  for(const dx of [-.75,.75])for(const dy of [-.43,.43])mesh.box(...p(dx,dy,0),.10,.10,.73,'#6a503b',rotation);
  mesh.box(...p(0,0,.65),1.7,1.06,.07,'#7b5a3f',rotation);
  mesh.box(...p(0,0,.72),1.8,1.2,.08,'#a78b64',rotation);
  for(let i=1;i<6;i++)mesh.cylinder(p(-.87,-.6+i*.2,.801),p(.87,-.6+i*.2,.801),.004,'#74583e',4);
}
function drawGateSeasonProp(mesh,prop,time=0){
  const m=GATE_SEASON_MATERIALS,x=prop.x||0,y=prop.y||0,z=prop.z||0,rotation=prop.rotation||0;
  // A carried object's dimensions remain fixed throughout its handoff. The
  // staging sampler chooses a size both carriers can hold, including children.
  const portable=prop.portable||prop.held;
  const size=portable?Math.max(.64,Math.min(1.05,prop.scale||1)):1;
  const c=Math.cos(rotation),s=Math.sin(rotation),p=(dx,dy,h)=>[x+(dx*c-dy*s)*size,y+(dx*s+dy*c)*size,z+h*size];
  const profile=points=>points.map(([radius,height])=>[radius*size,height*size]);
  switch(prop.type){
    case 'table':drawGateSeasonTable(mesh,x,y,z,rotation);break;
    case 'bowl':storyStageBowl(mesh,x,y,z,(prop.radius||.22)*size,.17*size,prop.colour||'#4e8888',true);break;
    case 'meal':
      if(prop.variant==='rice-parcel'){
        const corners=[p(-.24,-.15,.02),p(.23,-.15,.02),p(.21,.15,.02),p(-.22,.15,.02)];
        const fold=p(.02,-.01,.17);
        for(let i=0;i<4;i++)mesh.tri(corners[i],corners[(i+1)%4],fold,['#829356','#657b4c','#9ca766','#768855'][i]);
        mesh.cylinder(p(-.04,-.15,.025),fold,.014*size,'#d3bd88',6);
        mesh.cylinder(fold,p(.045,.15,.025),.014*size,'#d3bd88',6);break;
      }
      storyStageBowl(mesh,x,y,z,.18*size,.12*size,'#ac8665');
      mesh.ellipsoid(x,y,z+.10*size,.137*size,.137*size,.045*size,'#e0d6ae',14);break;
    case 'grain':
      for(let i=0;i<3;i++)storyStageSack(mesh,x+(i-1)*.31,y+(i%2)*.10,z,.51,prop.colour||'#b9a77e');break;
    case 'paddle':{
      const points=prop.endpoints;
      const a=points?.[0]||p(0,-.95,.06),b=points?.[1]||p(0,.95,.06);
      mesh.cylinder(a,b,.022,'#a2835b',10);
      const axis=storyStageUnit(storyStageSub(b,a));
      const side=storyStageUnit(storyStageCross(axis,Math.abs(axis[2])>.9?[1,0,0]:[0,0,1]));
      const at=(q,w)=>b.map((v,i)=>v+axis[i]*q+side[i]*w);
      mesh.quad(at(-.2,-.10),at(.35,-.13),at(.43,.13),at(-.2,.10),'#b89a6e');
      mesh.cylinder(a,a.map((v,i)=>v+side[i]*.16),.025,'#7b6044',8);break;
    }
    case 'cloth':{
      const hanging=prop.hanging||prop.state==='hanging';
      for(let i=0;i<8;i++){
        const a=i/8,b=(i+1)/8,point=(u,v)=>hanging?p((u-.5)*.8,.018*Math.sin(u*Math.PI*8+time*.6)*v,-v*.86):p((u-.5)*(portable?.40:.67),(v-.5)*(portable?.52:.50),.012+.008*Math.sin(u*Math.PI*6));
        mesh.quad(point(a,0),point(b,0),point(b,1),point(a,1),prop.colour||m.indigo);
      }
      if(prop.variant==='water-marks'){
        for(let i=0;i<3;i++)mesh.cylinder(p(-.16,-.13+i*.10,.025),p(.14-i*.03,-.11+i*.10,.025),.014*size,'#333d62',5);
        mesh.cylinder(p(.10,.15,.025),p(.10,.15,.033),.025*size,'#333d62',8);
      }
      break;
    }
    case 'map':case 'ledger':{
      const map=prop.type==='map',w=portable?.45:map?1.15:.46,d=portable?.72:map?.72:.55;
      mesh.box(x,y,z,(w+.04)*size,(d+.04)*size,.012*size,map?'#927e57':'#6b4c3c',rotation);
      mesh.box(x,y,z+.013*size,w*size,d*size,.008*size,'#ded2a6',rotation);
      if(map){
        const path=[[-.45,-.18],[-.29,.08],[-.1,-.04],[.14,.18],[.39,.21]];
        const mark=(dx,dy,h)=>p(dx*w/1.15,dy*d/.72,h);
        for(let i=1;i<path.length;i++)mesh.cylinder(mark(...path[i-1],.024),mark(...path[i],.024),.012*size,'#6d8b8e',6);
        if(prop.unfold!==undefined){
          // A creased flap opens across the blank edge to uncover the old canal.
          const angle=(1-prop.unfold)*Math.PI,flap=(u,v,lift=0)=>p(.48+Math.cos(angle)*u,v,.034+Math.sin(angle)*u+lift);
          mesh.quad(flap(0,-.34),flap(.43,-.34),flap(.43,.34),flap(0,.34),'#cdbb92');
          if(prop.unfold>.5){
            const canal=[[.01,.17],[.11,.10],[.19,.13],[.29,-.03],[.39,-.08]];
            for(let i=1;i<canal.length;i++)mesh.cylinder(flap(...canal[i-1],.009),flap(...canal[i],.009),.012,'#78583d',6);
          }
        }
        for(const [dx,dy]of [[-.32,-.2],[.28,.12],[.06,-.24]])mesh.box(...mark(dx,dy,.024),.07*w/1.15*size,.055*size,.014*size,'#877251',rotation);
      }else for(let i=0;i<6;i++)mesh.cylinder(p(-w*.37,-d*.36+i*d*.123,.023),p(w*(.35-(i%3)*.098),-d*.36+i*d*.123,.023),.0035*size,'#766c55',4);
      break;
    }
    case 'lantern':
      if(prop.state===0&&z>.26){
        mesh.box(x,y,0,.26,.26,z-.02,'#7c6449');
        mesh.box(x,y,z-.04,.36,.36,.04,'#a68e67');
      }
      gateSeasonLathe(mesh,x,y,z,[[.10,0],[.12,.04],[.09,.06],[.09,.27],[.12,.29],[.02,.37]],['#766653','#dbc587','#635642']);
      mesh.ellipsoid(x,y,z+.16,.045,.045,.08,'#efc371',10);break;
    case 'basket':
      gateSeasonLathe(mesh,x,y,z,profile([[.16,0],[.23,.04],[.27,.30],[.25,.33],[.22,.30],[.14,.04]]),['#b59a6d','#9c8159']);
      for(let i=0;i<5;i++)gateSeasonLathe(mesh,x,y,z,profile([[.232+i*.008,.07+i*.05],[.234+i*.008,.079+i*.05]]),'#745e41',20);
      mesh.cylinder(p(-.23,0,.31),p(-.18,0,.52),.017*size,m.edge,8);mesh.cylinder(p(.23,0,.31),p(.18,0,.52),.017*size,m.edge,8);
      mesh.cylinder(p(-.18,0,.52),p(.18,0,.52),.017*size,m.edge,8);break;
    case 'bench':
      for(const dx of [-.51,.51])mesh.box(...p(dx,0,0),.10,.32,.43,m.wood,rotation);
      mesh.box(...p(0,0,.43),1.3,.44,.07,m.edge,rotation);break;
    case 'stretcher':
      for(const side of [-1,1])mesh.cylinder(p(side*.39,-1.2,.35),p(side*.39,1.2,.35),.045,m.wood,10);
      mesh.quad(p(-.37,-.92,.36),p(.37,-.92,.36),p(.37,.92,.36),p(-.37,.92,.36),'#d5cfb2');
      for(const dx of [-.3,.3])for(const dy of [-.72,.72])mesh.box(...p(dx,dy,0),.06,.06,.34,m.wood,rotation);
      mesh.ellipsoid(...p(0,.65,.4),.25,.16,.06,'#e2d9b9',12);break;
    case 'sign':
      mesh.box(...p(0,0,0),.09,.09,1.45,m.wood,rotation);
      if(prop.variant==='knock-post')break;
      mesh.box(...p(0,0,.92),.85,.06,.47,'#d4c59b',rotation);
      for(let i=0;i<3;i++)mesh.cylinder(p(-.31,-.035,1.04+i*.11),p(.25-i*.055,-.035,1.04+i*.11),.008,'#6a674f',5);break;
    case 'bell':
      for(const side of [-1,1])mesh.box(x+side*.46,y,z,.10,.16,1.75,m.wood);
      mesh.box(x,y,z+1.65,1.05,.18,.12,m.edge);
      gateSeasonLathe(mesh,x,y,z+1.04,[[.30,0],[.29,.04],[.18,.20],[.14,.40],[.04,.47]],['#a88a50','#c7ac68']);
      mesh.cylinder([x,y,z+1.51],[x,y,z+1.66],.026,'#746141',8);
      mesh.cylinder([x,y,z+1.24],[x,y,z+.96],.028,'#746141',8);
      mesh.cylinder([x,y,z+.98],[x,y-.08,z+.54],.012,'#c6b58e',6);break;
    case 'loom':
      for(const side of [-1,1])mesh.box(...p(side*.55,0,0),.09,.15,1.45,m.wood,rotation);
      for(const h of [.15,1.35])mesh.cylinder(p(-.6,0,h),p(.6,0,h),.07,m.edge,12);
      for(let i=0;i<19;i++)mesh.cylinder(p(-.46+i*.05,0,.2),p(-.46+i*.05,0,1.32),.004,'#cdbb94',4);
      mesh.quad(p(-.47,-.012,.2),p(.47,-.012,.2),p(.47,-.012,.75),p(-.47,-.012,.75),prop.colour||'#6f8190');break;
  }
}
function drawGateSeasonProps(mesh,frame){
  const season=frame.season;if(!season)return;
  const time=frame.time||0;
  if(season.set==='ferry')gateSeasonWater(mesh,time,false,season.waterLevel);
  if(season.set==='riverbank')gateSeasonWater(mesh,time,true,season.waterLevel);
  if(season.set==='dyehouse')for(const side of [-1,1])for(let i=0;i<3;i++){
    const x=side*5.4,y=4.1+i*.92,top=2.61;
    for(let j=0;j<7;j++){
      const a=j/7,b=(j+1)/7,p=(u,v)=>[x+Math.sin(time*.7+u*3.1+i)*.06*v,y+(u-.5)*.75,top-v*(1.05+i*.16)];
      mesh.quad(p(a,0),p(b,0),p(b,1),p(a,1),['#496580','#7b6c8f','#9c8c68'][i]);
    }
  }
  for(const prop of season.props||[])drawGateSeasonProp(mesh,prop,time);
}
