'use strict';

// Metres, +Y into the pavilion, +Z up. Keep the middle approach and the
// 0..7 m confrontation area free of blocking scenery.
function buildDramaFuneralSet(mesh,{roadView=false,after=false}={}) {
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const rod=(a,b,r,c,segments=6,end=r)=>mesh.cylinder(a,b,r,c,segments,end);
  const oval=(x,y,z,rx,ry,rz,c,n=6)=>mesh.ellipsoid(x,y,z,rx,ry,rz,c,n);
  const floor=(x0,y0,x1,y1,z,c)=>mesh.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],c);
  const stone='#afa494',cream='#e7d7bb',gold='#be8a46',wood='#653c31';
  const plaster='#d3b993',shadow='#917762',leaf='#526a4a',leafDark='#425342';

  // The platform is flush with the processional walk so actors keep their
  // normal grounded animation when crossing the threshold.
  floor(-65,-56,65,59,-.065,'#828d75');
  floor(-20,-17,20,15,-.035,'#aca395');
  floor(-2.55,-17,2.55,0,-.015,'#b7b0a2');
  box(0,6,-.29,11.8,12.05,.29,stone);
  for(let j=0;j<6;j++)for(let i=0;i<8;i++){
    const x=-5.8+i*1.45,y=j*2+.027;
    floor(x+.023,y,x+1.425,y+1.947,.009,['#ccc0ae','#c4b7a6','#c9bdac'][(i*2+j)%3]);
  }
  floor(-1.30,.04,1.30,7.8,.025,'#706663');
  for(const x of [-1.25,1.19])floor(x,.06,x+.065,7.75,.028,'#a3907b');
  box(0,-.12,-.047,11.8,.25,.047,'#afa394');

  // White stone column bases and red-lacquered posts are only at the perimeter.
  for(const x of [-5.47,5.47])for(const y of [.45,4.0,7.75,11.68]){
    box(x,y,0,.8,.8,.22,'#b7a99a');
    box(x,y,.21,.61,.61,.31,cream);
    box(x,y,.52,.37,.37,3.63,wood);
    for(const z of [2.79,3.03,3.27])box(x,y,z,.409,.409,.06,gold);
    box(x,y,3.94,.62,.60,.21,plaster);
    // Short knee-braces sit above the seated extras and walking cast.
    for(const sign of [-1,1]){
      rod([x,y,3.58],[x+sign*.54,y,4.14],.077,'#88705a',5);
    }
  }
  for(const x of [-5.48,5.48]){
    box(x,6,4.04,.38,12.56,.27,wood);
    // Rather than opaque side walls, open bays give the lens breathing room.
    for(const y of [1.23,2.47,5.04,6.37,8.73,10.05]){
      box(x,y,.13,.28,.21,.58,plaster);
    }
    box(x,6,.69,.37,11.8,.13,'#bfa589');
    box(x,6,.11,.38,11.8,.16,stone);
  }
  box(0,11.93,.02,11.22,.18,4.36,plaster);
  box(0,11.80,2.94,11.12,.062,.12,'#a68062');
  box(0,11.80,.04,11.13,.071,.19,cream);
  for(const x of [-4.18,4.18]){
    box(x,11.79,1.01,1.00,.034,1.66,'#875f43');
    box(x,11.76,1.12,.83,.034,1.47,'#4f5249');
    for(const dx of [-.27,-.09,.09,.27])box(x+dx,11.73,1.11,.038,.032,1.51,'#bb9a6e');
    box(x,11.72,1.85,.85,.042,.04,'#bb9a6e');
  }
  // Stepped, steep Thai gable with deep eaves and a fully closed weather roof.
  // Ceiling and roof do not sit on the same plane, even in software rendering.
  const roofSpan=[[-6.13,4.15],[-4.10,4.9],[-2.65,5.11],[0,7.27],[2.65,5.11],[4.10,4.9],[6.13,4.15]];
  const y0=-.75,y1=12.74;
  const roofTile=['#813c28','#9b4730','#93422c','#9c4b31','#8e3e2c','#723926'];
  for(let i=0;i<roofSpan.length-1;i++){
    const [xa,za]=roofSpan[i],[xb,zb]=roofSpan[i+1];
    mesh.quad([xa,y0,za],[xb,y0,zb],[xb,y1,zb],[xa,y1,za],roofTile[i]);
    mesh.quad([xb,y0,zb-.11],[xa,y0,za-.11],[xa,y1,za-.11],[xb,y1,zb-.11],'#685141');
    for(const y of [y0,y1]){
      rod([xa,y,za],[xb,y,zb],.074,gold,5);
      rod([xa,y,za-.11],[xb,y,zb-.11],.079,'#7e4032',5);
    }
    for(let row=1;row<9;row++){
      const f=row/9, xx=xa+(xb-xa)*f, zz=za+(zb-za)*f+.014;
      rod([xx,y0+.022,zz],[xx,y1-.022,zz],.023,i%2?'#78402e':'#7b3f30',4);
    }
  }
  for(const y of [y0+.035,y1-.035]){
    const c=[0,y,4.18];
    for(let i=0;i<roofSpan.length-1;i++){
      const [xa,za]=roofSpan[i],[xb,zb]=roofSpan[i+1];
      mesh.tri(c,[xb,y,zb-.12],[xa,y,za-.12],i%2?'#ba824a':'#c69655');
    }
    // A small gold finial reads as a temple, not as another residential roof.
    rod([0,y,7.20],[0,y-.18,7.77],.108,gold,6,.049);
    rod([0,y-.18,7.77],[.05,y-.39,8.04],.057,'#dba856',6,.009);
    for(const x of [-6.12,6.12]){
      rod([x,y,4.16],[x*1.027,y-.19,4.42],.063,gold,5,.014);
    }
  }
  rod([0,y0,7.28],[0,y1,7.28],.082,'#8b5032',7);
  for(const y of [1.14,4.18,7.68,10.63]){
    box(0,y,3.99,11.15,.29,.21,'#79533d');
    rod([0,y,3.99],[0,y,3.58],.037,'#775d40',5);
    rod([0,y,3.58],[0,y,3.41],.20,'#dfc182',10,.22);
    rod([0,y,3.41],[0,y,3.32],.15,'#f2e4b9',8,.10);
  }

  // Black/ivory swags are sculpted strips, kept on the rear edge of the set.
  for(const x of [-4.75,-2.4,0,2.4,4.75]){
    for(let i=0;i<12;i++){
      const f=i/12,g=(i+1)/12;
      const point=(t,h)=>[x+(t-.5)*2.29,11.55-.031*Math.sin(t*Math.PI),3.79-.38*Math.sin(t*Math.PI)-h];
      mesh.quad(point(f,0),point(g,0),point(g,.11),point(f,.11),'#eee5d1');
      mesh.quad(point(f,.118),point(g,.118),point(g,.285),point(f,.285),i%2?'#3f3c3e':'#363437');
    }
  }
  if(!roadView&&!after){
  // Banquet chairs face the portrait. Broad aisles remain between wings and
  // the processional carpet: sit actor centres here at z=0 on usual rig.
  for(const s of [-1,1])for(const y of [1.97,3.14,4.31,5.48,6.65])for(const x of [2.92,3.74,4.56]){
    const xx=s*x,col=x===2.92?'#52443f':'#594943';
    box(xx,y,.40,.52,.52,.095,col);
    for(const dx of [-.209,.209])for(const dy of [-.192,.192])
      box(xx+dx,y+dy,.018,.046,.048,.40,'#5b5b59');
    box(xx,y-.238,.45,.495,.062,.55,col);
  }

  // Low offering tables, casket, faceted ivory urn, and a relief portrait
  // with a hand-laid likeness. Nothing is a texture or network resource.
  box(-2.15,9.76,.015,4.20,1.82,.36,'#7c6b5d');
  box(-2.04,9.79,.38,3.26,1.31,.67,'#e9dfcf');
  box(-2.04,9.79,1.05,3.30,1.34,.14,'#f2e9d7');
  box(-2.04,9.098,.44,3.16,.026,.08,'#c99b56');
  box(-2.04,9.094,.93,3.19,.031,.083,'#d3ae70');
  for(const x of [-3.02,-2.03,-1.04]){
    box(x,9.057,.63,.21,.071,.15,'#ae865a');
    box(x,9.018,.668,.245,.036,.029,'#f2dfa9');
  }
  const px=-1.8,py=8.35;
  box(-1.85,8.6,.02,2.05,.82,.92,'#785249');
  box(-1.85,8.60,.95,2.12,.87,.107,'#e9d9bf');
  box(px,py,.998,.86,.43,.13,wood);
  box(px,py,1.126,.21,.14,.45,wood);
  box(px,py,1.43,1.05,.104,1.46,'#cda15c');
  box(px,py-.060,1.487,.933,.052,1.346,'#2d2628');
  const plane=py-.09;
  function silhouette(points,c,h=0){
    const v=points.map(([u,z])=>[px+u,plane-h,z]);
    for(let i=1;i<v.length-1;i++)mesh.tri(v[0],v[i],v[i+1],c);
  }
  silhouette([[-.423,1.54],[.423,1.54],[.423,2.78],[-.423,2.78]],'#caaf9b',.005);
  silhouette([[-.38,1.55],[.38,1.55],[.314,1.79],[.164,1.92],[-.16,1.92],[-.31,1.79]],'#5e5a57',.011);
  oval(px,plane-.018,2.209,.231,.013,.427,'#393134',14);
  oval(px,plane-.033,2.223,.173,.012,.270,'#d9b59d',14);
  silhouette([[-.16,2.44],[-.04,2.51],[.12,2.48],[.17,2.38],[.076,2.382],[.01,2.43],[-.083,2.372],[-.159,2.341]],'#453b3a',.047);
  silhouette([[-.068,1.997],[.064,1.997],[.066,1.903],[0,1.862],[-.065,1.902]],'#caa28b',.043);
  silhouette([[-.12,1.916],[0,1.816],[.12,1.916],[.072,1.927],[-.073,1.927]],'#ecdbc4',.046);
  for(const dx of [-.075,.075]){
    oval(px+dx,plane-.05,2.241,.033,.008,.009,'#52453e',8);
    oval(px+dx,plane-.046,2.293,.044,.006,.007,'#7a5e54',7);
  }
  silhouette([[.005,2.225],[.037,2.155],[-.022,2.152]],'#be947f',.047);
  oval(px,plane-.052,2.078,.047,.006,.013,'#ab7265',8);
  // Diagonal black memorial ribbon, sitting on the frame instead of in it.
  silhouette([[.24,2.86],[.39,2.86],[.525,2.65],[.525,2.53]],'#312f32',.025);
  silhouette([[.25,2.86],[.31,2.86],[.525,2.58],[.525,2.51]],'#a79585',.027);

  box(-.20,9.13,.015,.70,.57,1.05,'#7d6252');
  rod([-.20,9.13,1.073],[-.20,9.13,1.155],.202,'#f2e3cc',12,.207);
  rod([-.20,9.13,1.155],[-.20,9.13,1.450],.207,'#d5c09e',12,.16);
  rod([-.20,9.13,1.450],[-.20,9.13,1.562],.173,'#efe0c8',12,.045);
  rod([-.20,9.13,1.545],[-.20,9.13,1.610],.042,gold,7,.011);
  for(const x of [-2.88,-.67]){
    box(x,8.45,.025,.34,.35,.74,'#706258');
    rod([x,8.45,.767],[x,8.45,.86],.081,gold,7,.053);
    rod([x,8.45,.86],[x,8.45,1.15],.043,'#ebd6ad',7,.037);
    oval(x,8.45,1.168,.024,.020,.041,'#ffd487',7);
  }

  function blossom(x,y,z,r,tint){
    const points=Array.from({length:5},(_,i)=>{
      const a=(i+.3)*2*Math.PI/5;
      return [x+Math.cos(a)*r,y+Math.sin(a)*r,z];
    });
    for(let i=0;i<5;i++){
      const next=points[(i+1)%5];
      mesh.tri([x,y,z+r*.40],points[i],next,tint);
      mesh.tri([x,y,z-r*.34],next,points[i],tint);
    }
  }
  function flowerStand(x,y,width,tall) {
    const top=tall?1.43:1.22;
    box(x,y,.025,.32,.36,top-.08,'#745747');
    rod([x,y,top-.19],[x,y,top-.02],width*.24,cream,8,width*.32);
    oval(x,y,top+.06,width*.62,.42,.27,leafDark,8);
    const colours=['#eee4d6','#e4d3ae','#fff0df','#d0b468','#e5d9c4'];
    for(let i=0;i<13;i++){
      const angle=i*2.4,d=.14+.72*((i*5)%13)/12;
      const xx=x+Math.cos(angle)*width*.54*d;
      const yy=y+Math.sin(angle)*.32*d;
      const z=top+.07+.31*(1-d)+.095*Math.sin(angle);
      blossom(xx,yy,z,.14,colours[i%colours.length]);
      if(i%3===0)blossom(xx,yy-.02,z+.045,.039,'#c39d61');
    }
    box(x,y-.23,top-.24,width*.52,.045,.12,'#d5c9b9');
    box(x,y-.255,top-.202,width*.43,.009,.007,'#9c8e7b');
  }
  for(const [x,y,w,h] of [[-4.45,8.42,1.06,true],[-3.54,9.18,.81,false],[.03,10.14,1.13,true],[2.82,9.86,1.07,true],[4.42,9.25,1.01,true]]) flowerStand(x,y,w,h);

  }

  // Rear boundary and trees supply an enclosed temple precinct through side
  // gaps without a second scene or castle skyline.
  for(const s of [-1,1]){
    box(s*13.4,6,.015,.5,35,1.42,'#c8bfac');
    box(s*13.4,6,1.42,.66,35,.135,'#a9aa99');
    for(const y of [-10,2.7,12.7,22.2]){
      const x=s*(9.65+(y%3)*.24);
      const height=3.93+(y%3)*.22;
      rod([x,y,-.04],[x+s*.30,y,height*.76],.195,'#655441',7,.084);
      oval(x+s*.23,y,height*.81,1.47,1.18,1.28,leaf,6);
      oval(x+s*1.03,y-.17,height*.64,1.3,.98,1.05,leafDark,6);
      oval(x-s*.60,y+.23,height*.67,1.13,1.06,.93,'#5b7450',6);
    }
    for(const y of [-3.92,1.7,6.1]){
      const x=s*7.72;
      rod([x,y,-.035],[x,y,.48],.43,'#886859',9,.52);
      oval(x,y,.64,.64,.61,.43,leafDark,6);
      oval(x+s*.17,y,.91,.52,.46,.31,leaf,6);
    }
  }
  box(0,23,.015,26.8,.47,1.40,'#c5bcaa');
  box(0,23,1.41,26.8,.64,.17,'#a9aa99');
}
// Parked at the temple exit: a period-neutral pickup, no logos or texture.
// Local forward is +Y; the outline is symmetrical about the cabin centre.
function buildDramaRoadPickup(mesh,x,y,yaw=0){
  const c=Math.cos(yaw),s=Math.sin(yaw),at=(u,v,z)=>[x+c*u-s*v,y+s*u+c*v,z];
  const box=(u,v,z,w,d,h,col)=>{
    const [a,b]=at(u,v,0);mesh.box(a,b,z,w,d,h,col,yaw);
  };
  const panel=(p,col)=>mesh.quad(...p.map(a=>at(...a)),col);
  const body='#557264',light='#688779',dark='#334f47',rubber='#273135',glass='#37535c',trim='#acac9c';
  box(0,0,.44,1.62,4.42,.38,body);
  box(0,.30,.35,1.38,3.95,.26,'#343b37');
  box(0,1.39,.75,1.68,1.63,.30,body);
  box(0,1.45,1.025,1.60,1.50,.041,light);
  box(0,-1.30,.78,1.51,1.71,.11,'#555749');
  box(-.81,-1.22,.81,.10,1.87,.37,body);
  box(.81,-1.22,.81,.10,1.87,.37,body);
  box(0,-2.135,.78,1.68,.10,.37,dark);
  box(0,2.215,.55,1.80,.105,.15,trim);
  box(0,-2.235,.54,1.79,.11,.13,trim);
  box(0,2.176,.80,.62,.038,.18,'#343e3d');
  for(let k=0;k<3;k++)box(0,2.199,.826+k*.036,.60,.016,.016,trim);
  for(const side of [-1,1]){
    const rail=side*.795;
    panel([[rail,-.43,.85],[rail,.70,.85],[side*.745,.44,1.56],[side*.733,-.50,1.56]],body);
    panel([[rail,-.33,1.09],[rail,.56,1.09],[side*.747,.36,1.49],[side*.735,-.42,1.49]],glass);
    box(rail,-.20,1.004,.028,.13,.032,trim);
    box(side*.60,2.18,.862,.27,.042,.19,'#e5e0ba');
    box(side*.69,-2.20,.837,.19,.036,.19,'#8b4641');
    for(const axle of [-1.41,1.37]){
      const outer=side*.89,inner=side*.64;
      mesh.cylinder(at(inner,axle,.40),at(outer,axle,.40),.386,rubber,18);
      mesh.cylinder(at(outer,axle,.40),at(outer+side*.02,axle,.40),.248,'#727878',14);
      mesh.cylinder(at(outer+side*.02,axle,.40),at(outer+side*.04,axle,.40),.100,'#a0a59d',10);
    }
  }
  panel([[-.77,.73,1.058],[.77,.73,1.058],[.739,.446,1.56],[-.739,.446,1.56]],glass);
  panel([[-.735,-.51,1.56],[.735,-.51,1.56],[.784,-.48,1.16],[-.784,-.48,1.16]],glass);
  box(0,-.033,1.548,1.55,1.03,.060,light);
  box(0,-2.212,.665,.355,.019,.12,'#d0cab2');
}

function buildDramaTempleRoad(mesh) {
  buildDramaFuneralSet(mesh,{roadView:true});
  const road='#777e78', stone='#9f988a', cream='#d5c9b0';
  mesh.quad([-19,-12.4,-.023],[19,-12.4,-.023],[19,-5.5,-.023],[-19,-5.5,-.023],road);
  for(const side of [-1,1]){
    mesh.box(side*11,-5.5,-.028,16.8,.14,.095,stone);
    mesh.box(side*11,-.50,-.028,7.9,.24,.56,cream);
    mesh.box(side*11,-.50,.526,8.0,.34,.085,stone);
  }
  for(const x of [-12,-9,-6,6,9,12]){
    mesh.box(x,-11.68,-.025,1.6,.093,.015,'#aca99b');
  }
  // Background stands opposite the parking area. Keep an open sightline
  // through the low gate, never put buildings between the actors and lens.
  for(const side of [-1,1]){
    mesh.box(side*11.9,-14.35,-.03,14.8,.39,.78,'#a9a793');
    mesh.box(side*11.9,-14.35,.725,15,.47,.119,'#b4b1a0');
    mesh.box(side*4.45,-14.32,-.04,.64,.64,1.45,cream);
    mesh.box(side*4.45,-14.32,1.36,.82,.80,.14,stone);
    for(const [i,dx] of [0,2.8,6.2,10.1].entries()){
      const x=side*(4.99+dx),y=-15.2-i*.83,z=2.63+(i%3)*.36;
      mesh.cylinder([x,y,-.05],[x+side*.11,y,z],.16,'#635949',6,.082);
      mesh.ellipsoid(x,y,z+.30,1.02,1.01,1.32,'#577054',7);
      mesh.ellipsoid(x+side*.62,y+.21,z-.23,.71,.94,.78,'#657652',6);
    }
  }
  buildDramaBangkokSkyline(mesh,-103,false);
  buildDramaBangkokStreet(mesh);
  buildDramaRoadPickup(mesh,3.58,-8.16,-.10);
  // Rounded dark saloon for Teera, contrasted against the pickup bed.
  const x=-3.92,y=-7.76;
  const box=(u,v,z,w,d,h,col)=>mesh.box(x+u,y+v,z,w,d,h,col);
  box(0,0,.37,1.73,4.29,.27,'#303845');
  mesh.ellipsoid(x,y,.66,.887,2.21,.36,'#3d4a5b',12);
  mesh.ellipsoid(x,y-.10,1.01,.74,1.27,.44,'#66777f',12);
  mesh.ellipsoid(x,y-.14,1.32,.68,.91,.14,'#485568',12);
  for(const s of [-1,1]){
    box(s*.699,.08,1.034,.045,.07,.36,'#465364');
    box(s*.57,1.96,.71,.29,.12,.12,'#dbdfd6');
    box(s*.62,-1.86,.725,.31,.11,.105,'#88423f');
    for(const axle of [-1.32,1.31]){
      mesh.cylinder([x+s*.65,y+axle,.339],[x+s*.88,y+axle,.339],.345,'#272f35',14);
      mesh.cylinder([x+s*.88,y+axle,.339],[x+s*.902,y+axle,.339],.203,'#8d9498',12);
    }
  }
  box(0,2.049,.52,.63,.087,.13,'#262d39');
}
// Family office, late afternoon. +Y points toward the closed rear bookcase.
// The desk is solid; actors walk around the west/east edges, not through it.
const DRAMA_OFFICE_MARKS=Object.freeze({
  deskCenter:[0,1.35,.88],folderRest:[.29,1.76,.907],
  mala:[.61,2.32,0],teera:[-.20,.49,0],
  approach:[-1.70,-.42,0],ribbonRest:[.52,1.83,.919]
});
function buildDramaOfficeSet(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const quad=(x0,x1,y0,y1,z,c)=>mesh.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],c);
  const oak='#684c3c',dark='#47382f',gold='#b99a6d', wall='#9a8b77';
  quad(-6.1,6.1,-5.1,6.1,-.038,'#7e6852');
  for(let i=0;i<31;i++){
    const u=-6.1+i*.393;
    quad(u+.006,u+.385,-5.09,6.11,-.031,['#8a7058','#88705a','#957b61','#79644f'][i%4]);
  }
  // A flat rug under the desk is thinner than the characters' foot clearance.
  quad(-2.30,2.30,-.70,3.72,-.023,'#69534d');
  quad(-2.13,2.13,-.54,3.56,-.019,'#79595a');
  quad(-1.89,1.89,-.30,3.32,-.016,'#6d5856');
  box(0,5.76,-.035,11.87,.23,4.39,wall);
  box(5.82,.49,-.035,.23,10.65,4.39,wall);
  box(-5.82,.49,-.035,.23,10.65,4.39,wall);
  box(0,-4.78,-.035,11.80,.24,4.39,wall);
  box(0,.50,4.24,11.81,10.70,.16,'#b8ad96');
  for(const x of [-5.66,5.66])box(x,.55,.03,.105,10.45,.77,'#6e5546');
  for(const y of [-4.60,5.57])box(0,y,.03,11.30,.105,.77,'#6e5546');
  for(const y of [-4.55,5.53])box(0,y,.79,11.25,.12,.085,'#786452');
  box(-3.64,-4.615,.035,1.32,.10,2.64,oak);
  box(-3.64,-4.553,.084,1.18,.032,2.47,dark);
  box(-3.21,-4.505,1.051,.086,.074,.052,gold);
  box(2.12,-4.58,1.91,1.36,.10,.89,oak);
  box(2.12,-4.512,1.995,1.20,.034,.72,'#788476');
  for(const x of [-3.49,0,3.49])box(x,.42,4.045,.14,10.51,.195,'#8a7862');

  for(const x of [-4.9,4.9])box(x,5.59,-.01,.14,.08,3.88,'#786857');
  box(0,5.59,.02,11.73,.12,.19,'#594939');
  box(0,5.59,2.67,11.72,.09,.12,'#78644f');
  // A side window split into four panes. Those quads go behind a thin casing
  // so the broad glass and the frame do not fight in the fallback renderer.
  box(5.683,-.37,1.34,.053,3.05,1.65,'#b8b7a0');
  box(5.617,-.37,1.48,.035,2.82,1.40,'#b8c0a7');
  for(const y of [-1.77,-.39,1.01])box(5.574,y,1.40,.070,.045,1.57,'#635a48');
  for(const z of [1.42,2.19,2.96])box(5.57,-.37,z,.071,2.83,.045,'#635a48');
  box(5.57,-.37,1.33,.32,3.20,.11,oak);
  for(const y of [-1.91,1.17]){
    box(5.43,y,.78,.12,.26,2.60,'#6a615b');
    for(const d of [-.07,.02,.11])box(5.34,y+d,.78,.061,.049,2.57,'#756b60');
  }
  // Low shelves are a backdrop, never foreground occluders.
  for(const x of [-3.58,3.58]){
    box(x,5.07,.03,2.86,.80,.29,dark);
    box(x,5.39,.30,2.78,.13,2.02,oak);
    for(const dx of [-1.35,1.35])box(x+dx,5.1,.26,.13,.78,2.17,dark);
    for(const z of [.35,.97,1.62,2.30])box(x,5.11,z,2.71,.73,.097,dark);
    for(let n=0;n<10;n++)for(let k=0;k<3;k++){
      const slot=(n*5+k*3)%11;
      if(slot<2)continue;
      const h=.25+((n+k*2)%4)*.047;
      box(x-1.18+n*.238,4.92,.45+[0,.62,1.27][k],.145+(n%3)*.013,.23,h,
        ['#817364','#ab9580','#637568','#6f4d55','#a0815a'][(n+k)%5]);
    }
  }
  // Focal backdrop is an abstract landscape, not legible paperwork.
  box(0,5.54,2.19,2.13,.10,1.18,oak);
  box(0,5.475,2.27,1.97,.042,1.02,'#bbc0ac');
  mesh.tri([-.97,5.445,2.30],[.97,5.445,2.30],[-.40,5.445,2.99],'#7b9584');
  mesh.tri([.97,5.444,2.30],[-.22,5.444,2.30],[.67,5.444,2.84],'#82998e');
  // The table surface is at z=.885, with clear negative space for two hands.
  box(0,1.35,.805,2.94,1.12,.080,oak);
  box(0,1.35,.716,2.78,.96,.090,dark);
  for(const x of [-1.27,1.27])for(const y of [.94,1.76])box(x,y,-.013,.122,.145,.742,dark);
  box(0,1.29,.886,1.52,.79,.009,'#69504a');
  // Brass lamp stays on the west corner and does not intercept the folder.
  const x=-1.03,y=1.61;
  mesh.cylinder([x,y,.89],[x,y,.936],.152,gold,12,.131);
  mesh.cylinder([x,y,.936],[x,y,1.30],.023,gold,8);
  mesh.cylinder([x,y,1.27],[x,y,1.46],.197,'#cbb994',12,.093);
}

function drawDramaOfficeProps(mesh,frame){
  for(const prop of frame.props||[]){
    const [x,y,z]=prop.point;
    if(prop.id==='inheritance-folder'){
      const angle=prop.angle||0;
      const box=(u,v,up,w,d,h,c)=>mesh.box(
        x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle),z+up,w,d,h,c,angle);
      box(0,0,0,.32,.418,.02,'#8c5840');
      box(.011,-.01,.019,.282,.383,.012,'#e5d9bc');
      box(0,-.004,.03,.318,.415,.015,'#9b6345');
      box(0,-.059,.047,.216,.094,.003,'#cdc09f');
      for(const u of [-.071,-.021,.028,.067])box(u,-.059,.051,.023,.009,.002,'#7b756b');
    } else if(prop.id==='mourning-ribbon'){
      const col='#353035';
      if(prop.flat){
        mesh.box(x,y,z,.14,.106,.009,col,-.38);
        mesh.box(x-.030,y-.039,z+.009,.103,.032,.008,'#454044',-.62);
      }else{
        mesh.box(x,y,z,.107,.025,.09,col,.16);
        mesh.box(x-.016,y-.009,z-.035,.034,.022,.06,'#423c40',.33);
      }
    }
  }
}

function buildDramaRiverBank(mesh,{morning=false}={}){
  const flat=(x0,y0,x1,y1,z,c)=>mesh.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],c);
  const oval=(x,y,z,rx,ry,rz,c,n=6)=>mesh.ellipsoid(x,y,z,rx,ry,rz,c,n);
  const rod=(a,b,r,c)=>mesh.cylinder(a,b,r,c,6);
  const reeds=['#526357','#4f6b5d','#586f66'];
  // Cast stays on dry ground at y >= 1. The near bank descends in two
  // continuous bands; the far bank is only a silhouette with trees.
  flat(-110,-53.4,110,-1.86,-.44,morning?'#648e93':'#3e676e');
  flat(-55,1.12,56,32,-.018,morning?'#9b9981':'#686a5d');
  mesh.quad([-55,-1.86,-.46],[56,-1.86,-.46],[56,-.90,-.10],[-55,-.90,-.10],'#575e54');
  mesh.quad([-55,-.90,-.10],[56,-.90,-.10],[56,1.12,-.018],[-55,1.12,-.018],'#62645a');
  buildDramaBangkokWaterfront(mesh,morning);
  for(let i=0;i<20;i++){
    const x=-20+i*2.16+Math.sin(i*2.4)*.62,y=-54.75-(i%4)*.8-Math.sin(i*2.1)*.75;
    rod([x,y,-.31],[x+.13,y,1.84+(i%5)*.30],.135,'#53605a');
    const h=2.12+(i%5)*.30;
    oval(x,y,h,1.32,1.19,1.27,i%2?'#435e5b':'#50645d',6);
    if(i%3!==1)oval(x+.47,y+.09,h-.30,.88,.84,.92,'#485f5b',5);
  }
  for(let i=0;i<23;i++){
    const x=-13+i*1.16,y=-1.2+(i%4)*.39;
    if(Math.abs(x)<1.85)continue;
    for(let j=0;j<4;j++){
      const u=x+(j-1.5)*.075,v=y+.08*Math.sin(i+j),z=.29+((i+j)%5)*.11;
      rod([u,v,-.11],[u+(j-1.5)*.086,v+.045,z],.016,reeds[j%3]);
    }
    oval(x+.19,y+.18,-.03,.29,.24,.16,'#626a6b',5);
  }
  // A raised dry patch is tall enough for the seated pose, not an obstacle
  // between cast and camera. Low quiet framing leaves the river in the distance.
  const seated=[[-.77,1.36],[-.34,1.31],[-.14,1.46],[-.145,1.81],[-.37,1.94],[-.78,1.85],[-.89,1.60]];
  for(let i=0;i<seated.length;i++){
    const a=seated[i],b=seated[(i+1)%seated.length],top=.472;
    mesh.quad([...a,top],[...b,top],[b[0]+.04,b[1]-.038,-.025],[a[0]+.04,a[1]-.038,-.025],i%2?'#606a62':'#687269');
    mesh.tri([-.44,1.63,.474],[...a,top],[...b,top],'#7b8274');
  }
  for(const [x,y,w] of [[-2.5,1.7,.44],[2.77,2.84,.39],[2.53,.9,.23],[-3.16,.30,.32],[-1.82,.92,.28]]){
    oval(x,y,-.015,w,w*.71,w*.45,'#777a71',6);
  }
}
function drawDramaRiverSurface(mesh,frame){
  const t=frame.time||0;
  drawDramaBangkokTransit(mesh,t);
  for(let i=0;i<29;i++){
    const x=-29.4+i*2.15+.17*Math.sin(t*.84+i),y=-3.15-((i*7)%17)*2.65;
    const wide=.24+((i*3)%6)*.12,z=-.436+i*.0001;
    const left=[x-wide,y,z],right=[x+wide,y,z],tip=[x,y+.026+i%3*.013,z];
    mesh.tri(left,right,tip,i%4===1?'#6a9092':'#537b81');
  }
}

// Fictional Bangkok waterfront, not a reconstruction of a specific address.
// New residential towers sit behind low narrow shops, trees and a public pier.
function buildDramaBangkokSkyline(mesh,baseY=-92,night=true){
  const buildings=[
    [-86,-12,11,24],[-72,1,8,16],[-63,-9,10,32],[-51,7,7,23],[-40,-6,13,36],[-28,3,8,25],
    [-19,-11,11,39],[-4,6,10,27],[7,-12,13,41],[20,3,9,29],[30,-5,10,34],[42,-9,11,24],
    [56,6,8,32],[66,2,9,20],[79,-9,14,37],[91,-5,9,29]
  ];
  const fills=night?['#506b77','#4e6575','#547380','#526779','#66787b']:['#8299a0','#889eaa','#92a8b2','#87969f','#a1a8a4'];
  const lamp=night?['#9f9b7c','#c3ae78','#78909a','#607b8b']:['#9ca9a8','#b8c3bd','#94afbc','#82a3af'];
  for(const [i,[x,j,w,h]] of buildings.entries()){
    const y=baseY+j,d=5+(i%3)*1.55;
    const pastel=fills[i%fills.length];
    mesh.box(x,y,-.03,w,d,h,pastel);
    if(i%3===0)mesh.box(x-w*.10,y,h,w*.61,d*.72,h*.12,pastel);
    if(i%4===2)mesh.box(x+w*.10,y,h,.32,.31,3.3,'#75888c');
    for(let floor=1;floor<h/3.2;floor++){
      const z=floor*3.2;
      for(let unit=0;unit<3;unit++){
        const xx=x+(unit-1)*w*.296;
        const tint=lamp[(i*3+floor*7+unit*5)%4];
        // Some rooms remain dark; varied floor strips are never over the facade face.
        const strip=(face)=>mesh.quad([xx-w*.10,face,z],[xx+w*.10,face,z],
          [xx+w*.10,face,z+1.08],[xx-w*.10,face,z+1.08],tint);
        strip(y+d/2+.029);
        if(night&&i%3===1)strip(y-d/2-.029);
      }
    }
  }
}
function buildDramaBangkokWaterfront(mesh,morning=false){
  buildDramaBangkokSkyline(mesh,-86,!morning);
  const flat=(x0,y0,x1,y1,z,c)=>mesh.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],c);
  flat(-105,-112,105,-53,-.34,'#54666a');
  // Concrete embankment, service road, and an irregular row of lived-in shophouses.
  mesh.box(0,-53.45,-.41,204,.78,1.17,'#6f7874');
  flat(-102,-60.4,102,-55.1,.029,'#656e6e');
  for(let i=0;i<25;i++){
    const x=-84+i*6.9,y=-63.8+(i%3)*.58,h=4.8+(i%5)*.76,w=5.4-(i%4)*.37;
    const c=['#8a8981','#9b9a83','#899f9d','#9e998e','#788d99'][i%5];
    mesh.box(x,y,-.13,w,5.4,h,c);mesh.box(x,y+1.11,h,w,3.54,.58,c);
    mesh.box(x,y+2.72,h-.22,w+.22,.14,.27,'#666f6b');
    for(const dx of [-1.45,0,1.45]){
      mesh.box(x+dx,y+2.74,.13,.92,.065,2.77,i%4===2?'#a49875':'#5f7373');
      mesh.box(x+dx,y+2.744,3.53,.69,.065,1.06,i%3===0?'#bdab7d':'#6d818b');
    }
    if(i%2===0){
      mesh.box(x,y+3.22,2.84,w+.20,.99,.17,['#7a524e','#63878a','#89917d'][i%3]);
      mesh.box(x,y+3.738,3.00,w*.69,.048,.35,'#b7a487');
    }
    if(i%3===1){
      mesh.cylinder([x+2.3,-54.98,.02],[x+2.3,-54.98,3.23],.053,'#8e9692',6);
      mesh.box(x+2.3,-54.98,3.15,.43,.21,.11,'#c2b38a');
    }
  }
  // Floating passenger landing and covered waiting space.
  const px=5.4;
  mesh.box(px,-51.40,-.27,6.2,2.65,.46,'#767b72');
  mesh.box(px,-50.05,.09,6.36,.13,.17,'#65766f');
  mesh.box(px,-51.2,2.06,5.73,2.38,.21,'#668888');
  for(const x of [px-2.35,px+2.35])for(const y of [-52.12,-50.35])
    mesh.box(x,y,.08,.13,.13,2.07,'#a0a69b');
  mesh.box(px,-51.46,1.73,3.6,.105,.25,'#a09877');
  for(const dx of [-2.16,-.88,.28,1.6])
    mesh.box(px+dx,-51.65,.13,.52,.27,.60,'#586e70');
}
function drawDramaBangkokTransit(mesh,t){
  const x=-8.4+2.82*t,y=-29.1+.089*Math.sin(t*.56),z=-.445;
  const box=(a,b,low,w,d,h,c)=>mesh.box(x+a,y+b,z+low,w,d,h,c);
  const at=(a,b,z0)=>[x+a,y+b,z+z0];
  // Distant river bus; the moving hull and its glints read independently.
  mesh.quad(at(-3.81,-.62,.28),at(3.02,-.65,.25),at(4.06,0,.46),at(-3.81,0,.28),'#91a29a');
  mesh.quad(at(-3.81,.62,.28),at(-3.81,0,.28),at(4.06,0,.46),at(3.02,.65,.25),'#9aa49b');
  box(-.36,0,.17,6.6,1.31,.23,'#647f82');
  box(-.58,0,.39,5.12,1.18,.12,'#aab7ae');
  box(-.6,0,1.16,5.25,1.36,.16,'#6f8990');
  for(const u of [-2.93,-1.75,-.60,.64,1.82]){
    for(const side of [-1,1]){
      box(u,side*.53,.46,.043,.042,.75,'#a2b6b2');
      if(u<1)box(u+.49,side*.517,.55,.37,.027,.31,'#b2a78f');
    }
  }
  box(-.2,.42,1.32,.057,.052,.43,'#98a5a0');
  box(.012,.42,1.61,.37,.063,.116,'#c28a60');
  box(3.1,-.11,.43,.25,.23,.12,'#ccd4a9');
  for(let k=0;k<7;k++){
    const w=k*.32,a=-4.14-w;
    mesh.tri(at(a+.44,-.38-w*.54,.019),at(a-.42,-.49-w*.55,.019),at(a-.30,-.38-w*.51,.016),'#7c9d9c');
    mesh.tri(at(a+.44,.38+w*.54,.018),at(a-.30,.38+w*.51,.019),at(a-.42,.49+w*.55,.017),'#749797');
  }
  // Tiny walkers at the pier, lit shop awnings and traffic keep the far
  // bank in motion without adding detailed cast rigs to a city background.
  for(let i=0;i<7;i++){
    const x=-27+i*8.1+((t*.32+i*.2)%1.75),y=-54.28-(i%2)*.31;
    const col=['#afa592','#81948c','#a58670','#8f9c97'][i%4];
    const step=.085*Math.sin(t*3.6+i);
    for(const side of [-1,1])
      mesh.box(x+side*.11,y+side*step,.04,.11,.15,.63,'#5b7071');
    mesh.box(x,y,.64,.35,.24,.59,col);
    mesh.ellipsoid(x,y,1.37,.103,.097,.14,'#a2947d',5);
  }
  for(let i=0;i<3;i++){
    const u=-34+((t*(4.2-i*.6)+i*22)%67);
    mesh.box(u,-57.9,.06,2.22,.82,.72,['#727f84','#8c8a82','#867c76'][i]);
    mesh.box(u+.97,-57.47,.22,.14,.046,.12,'#b9b18d');
  }
}

function buildDramaBangkokStreet(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const flat=(x0,y0,x1,y1,z,c)=>mesh.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],c);
  const face=(x,y,z,w,h,c)=>mesh.quad([x-w/2,y,z],[x+w/2,y,z],[x+w/2,y,z+h],[x-w/2,y,z+h],c);
  flat(-43,-22.4,43,-16.9,-.026,'#727b77');
  flat(-3.78,-16.89,3.78,-12.40,-.025,'#878c83');
  flat(-43,-24.0,43,-22.41,.019,'#b5aa93');
  for(const x of [-25,-18,-11,11,18,25])box(x,-19.5,-.024,2.4,.14,.016,'#aaa69a');
  for(const x of [-2.0,-1.3,-.65,0,.65,1.3,2.0])box(x,-21.49,-.022,.38,1.42,.015,'#bdb5a1');
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const x=side*(4.25+i*4.57),y=-27.1-(i%3)*.47,h=4.1+i%3*.94,w=3.95;
      box(x,y,.02,w,5.2,h,['#bab9a9','#c1a596','#a8b5a7'][i%3]);
      face(x,y+2.626,h-.18,w+.13,.28,'#778277');
      face(x,y+2.627,.12,2.32,2.22,'#637473');
      face(x,y+2.628,2.76,2.45,1.06,['#8b9f9d','#b5b4a2','#81939b'][i%3]);
      box(x,y+3.00,2.46,w-.15,.92,.19,['#97725e','#a49a75','#658984'][i%3]);
      box(x,y+3.44,2.29,w-.17,.055,.18,['#9d725c','#a99d73','#618680'][i%3]);
      // Concrete steps, two shutters, planter and a wall air conditioner.
      for(const dx of [-.76,.65])face(x+dx,y+2.671,.31,.67,1.68,'#a2b1a8');
      box(x,y+2.82,.016,2.72,.43,.19,'#a1a397');
      box(x-1.23,y+2.72,3.29,.54,.30,.34,'#d0c8b5');
      box(x-1.51,y+3.18,.039,.34,.34,.36,'#9b8474');
      if(!i)mesh.ellipsoid(x-1.51,y+3.17,.53,.28,.24,.29,'#788f70',5);
    }
    for(const x of [side*3.25,side*12]){
      mesh.cylinder([x,-23.73,.01],[x,-23.73,4.18],.063,'#7a837b',6);
      box(x,-23.45,4.17,.19,.67,.07,'#879087');
      box(x,-23.14,4.12,.36,.21,.096,'#b5b6a0');
    }
  }
  for(const y of [-23.71,-23.65])mesh.cylinder([-21,y,3.91],[21,y,3.91],.017,'#727e79',5);
}
function buildDramaEmergencyBay(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const rail=(a,b,r,c)=>mesh.cylinder(a,b,r,c,8);
  const wall='#aabfba', band='#839f9d', rim='#d5d7c6', metal='#879ca1';
  // Full acoustic room behind the patient, with no partition on camera side.
  box(0,1.4,-.20,10.7,10.5,.201,'#8aabab');
  box(0,6.5,.002,10.7,.20,3.7,wall);
  box(-5.1,1.45,.002,.20,10.3,3.7,wall);
  box(5.1,1.45,.002,.20,10.3,3.7,wall);
  box(0,-3.6,.002,10.4,.20,3.7,wall);
  box(0,1.45,3.60,10.4,10.5,.18,'#d2dfd8');
  for(const x of [-3.48,3.42])box(x,6.36,.88,3.04,.067,.16,band);
  for(const x of [-4.96,4.96])box(x,1.48,.88,.071,10.06,.17,band);
  box(-2.52,6.37,.008,1.19,.12,2.18,'#778f8d');
  box(-2.52,6.30,1.23,.64,.044,.61,'#a6baba');
  box(-2.97,6.299,.96,.066,.060,.21,metal);
  box(2.32,6.34,1.82,2.38,.12,1.33,rim);
  box(2.32,6.269,1.90,2.20,.035,1.15,'#a6bcc3');
  for(const [x,w,h] of [[1.47,.26,.47],[1.75,.31,.67],[2.15,.43,.86],[2.55,.29,.57],[2.85,.22,.74],[3.18,.26,.49]]){
    box(x,6.245,1.931,w,.011,h,'#77979c');
    for(let i=0;i<Math.floor(h/.16);i++)box(x,6.237,2.04+i*.148,w*.47,.006,.026,'#b0b6a6');
  }
  box(2.31,6.219,1.89,.048,.037,1.19,metal);
  box(2.32,6.23,2.42,2.26,.036,.045,metal);
  for(const x of [-2.65,2.63])box(x,1.21,3.53,.54,2.95,.07,'#e0e5d9');
  for(const x of [-3.61,-2.98]){
    box(x,4.81,.38,.50,.54,.095,'#738f8e');
    box(x,5.05,.49,.50,.092,.43,'#829d9a');
    for(const dx of [-.19,.19])for(const dy of [-.20,.20])box(x+dx,4.81+dy,.008,.048,.058,.39,metal);
  }
  // Bed frame, mattress, pillow and folded blanket away from the sitting mark.
  const x=.31,y=1.65;
  box(x,y,.265,1.19,2.04,.082,metal);
  box(x,y,.36,1.14,2.03,.199,'#d9ded1');
  box(x,y,.558,1.14,2.03,.026,rim);
  box(x,2.39,.585,.91,.38,.111,'#e3e7dc');
  box(x,2.73,.23,1.21,.072,.62,metal);
  box(x,2.77,.49,1.18,.038,.34,'#c0d0cd');
  box(x,.57,.20,1.18,.07,.32,metal);
  box(x,.92,.584,1.07,.53,.058,'#84a4a9');
  for(let i=0;i<4;i++)box(x,.69+.113*i,.644,1.04,.018,.007,'#a9babc');
  for(const a of [-.48,.48])for(const b of [-.73,.73]){
    box(x+a,y+b,.05,.074,.087,.26,metal);
    rail([x+a-.05,y+b,.063],[x+a+.056,y+b,.063],.064,'#5a777b');
  }
  box(-.86,2.35,.012,.51,.53,.69,'#7d9e9d');
  box(-.86,2.35,.702,.54,.54,.045,'#cad5d2');
  box(-.86,2.059,.52,.243,.031,.031,metal);
  rail([-1.62,2.66,.01],[-1.62,2.66,1.81],.022,metal);
  rail([-1.84,2.65,1.78],[-1.40,2.65,1.78],.022,metal);
  for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5])
    rail([-1.62,2.66,.122],[-1.62+.27*Math.cos(angle),2.66+.27*Math.sin(angle),.066],.025,metal);
  // Curtain runs in a rail behind the cast, never across the camera.
  rail([-2.30,3.76,2.70],[2.71,3.76,2.70],.048,metal);
  for(const p of [-2.25,.24,2.65])rail([p,3.76,2.70],[p,3.76,3.64],.024,metal);
}
function drawDramaEmergencyCurtain(mesh,frame){
  const e=frame.props?.find(x=>x.id==='privacy-curtain');
  if(!e)return;
  const width=.44+e.open*3.86,left=-2.26;
  for(let i=0;i<24;i++){
    const x=left+width*i/24,u=left+width*(i+1)/24,y=3.76+(i%2?.045:-.036),v=3.76+(i%2?-.036:.045);
    mesh.quad([x,y,.48],[u,v,.48],[u,v,2.65],[x,y,2.65],i%2?'#699999':'#7faaaa');
    mesh.quad([x,y,.46],[u,v,.46],[u,v,.535],[x,y,.535],'#608e90');
  }
  for(const t of [0,.25,.50,.75,1]){
    const x=left+width*t;mesh.cylinder([x,3.76,2.64],[x,3.76,2.72],.018,'#95a9a9',5);
  }
}

function buildDramaFamilyHouse(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const flat=(x0,y0,x1,y1,z,c)=>mesh.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],c);
  const wall='#bcb4a1', walnut='#675346', neutral='#aa9987', dark='#4d4039';
  flat(-5.8,-4.9,5.8,5.1,-.01,'#a2927b');
  for(let i=0;i<17;i++){
    const x=-5.6+i*.66;
    flat(x,-4.89,x+.645,5.08,-.007,['#9d8469','#ab9379','#a99275'][i%3]);
  }
  box(0,-4.7,.00,11.4,.25,3.80,wall);
  box(-5.64,.15,.00,.25,9.9,3.8,wall);
  box(5.64,.15,.00,.25,9.9,3.8,wall);
  box(0,4.98,.00,11.4,.25,3.8,wall);
  box(0,.14,3.71,11.48,10.1,.18,'#dbd2be');
  flat(-2.98,-1.25,2.92,3.0,.006,'#766d65');
  flat(-2.82,-1.11,2.77,2.85,.009,'#8a7769');
  // Townhouse entry and bench. Keep the three cast marks in the conversation
  // area clear rather than forcing them to step through seats or the table.
  box(-3.14,4.82,.02,1.52,.10,2.82,walnut);
  box(-3.14,4.747,.096,1.36,.051,2.58,dark);
  box(-3.57,4.711,1.03,.146,.049,.06,'#b59a6d');
  for(const x of [-3.53,-2.75])box(x,4.72,.23,.047,.035,2.35,neutral);
  box(-3.96,3.98,.40,1.41,.55,.084,walnut);
  for(const x of [-4.52,-3.39])for(const y of [3.77,4.17])
    box(x,y,.009,.073,.073,.42,dark);
  // Background: layered city beyond a floor-to-ceiling fixed pane.
  box(1.78,4.83,.69,5.42,.032,2.47,'#526778');
  for(const [x,w,h,c] of [[-.48,.47,.96,'#677886'],[.23,.67,1.72,'#6e8490'],[.97,.62,1.11,'#708792'],
    [1.65,.48,1.82,'#6c7c8c'],[2.41,.53,1.2,'#869090'],[3.07,.62,1.61,'#778895'],[3.87,.42,1.1,'#77858a']]){
    box(x,4.803,.76,w,.013,h,c);
    for(let i=0;i<h/.26;i++)if(i%3!==1)box(x,4.790,.88+i*.26,w*.53,.008,.057,'#b2a88c');
  }
  for(const x of [-.91,.83,2.71,4.46])box(x,4.76,.65,.074,.07,2.58,'#62584c');
  for(const z of [.64,1.36,3.24])box(1.78,4.74,z,5.5,.085,.102,walnut);
  for(const x of [-1.03,4.57]){
    box(x,4.59,.53,.23,.14,2.87,'#a39a89');
    for(const d of [-.067,.02,.095])box(x+d,4.484,.54,.043,.063,2.82,'#b6aa93');
  }
  // Sofa stays back from the performance, with a narrow side table at frame left.
  const x=.57,y=3.83;
  box(x,y,.076,3.51,.88,.34,dark);
  for(const d of [-1.02,0,1.02])
    box(x+d,y-.11,.412,1.006,.67,.165,'#9b9195');
  box(x,y+.32,.49,3.37,.232,.67,'#87818b');
  for(const d of [-1.68,1.68])box(x+d,y,.29,.23,.84,.50,'#928990');
  box(-2.14,3.74,.018,.53,.48,.66,walnut);
  box(-2.14,3.74,.674,.59,.54,.047,dark);
  mesh.cylinder([-2.14,3.74,.728],[-2.14,3.74,1.12],.026,'#a99775',8);
  mesh.cylinder([-2.14,3.74,1.09],[-2.14,3.74,1.32],.211,'#d4c09e',10,.117);
  box(1.82,-.94,.036,.79,.53,.37,walnut);
  box(1.82,-.94,.405,.82,.59,.044,dark);
  box(1.8,-.93,.448,.18,.21,.026,'#a1a095');
  box(1.61,-.90,.448,.17,.16,.033,'#827777');
}

function buildDramaPickupCabin(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const rod=(a,b,r,c,n=7)=>mesh.cylinder(a,b,r,c,n);
  const exterior='#557264', trim='#435c57', dash='#465353', fabric='#7f847c';
  mesh.quad([-80,-72,-.22],[80,-72,-.22],[80,94,-.22],[-80,94,-.22],'#556563');
  mesh.quad([-3.9,-68,-.19],[3.9,-68,-.19],[3.9,92,-.19],[-3.9,92,-.19],'#687577');
  buildDramaBangkokSkyline(mesh,86);
  box(0,-.06,.048,1.87,2.54,.13,exterior);
  box(0,1.64,.44,1.81,1.25,.25,exterior);
  box(0,1.80,.686,1.76,1.05,.038,'#658176');
  for(const side of [-1,1]){
    const x=side*.955;
    box(x,.12,.14,.155,2.03,.76,trim);
    box(x,.10,.882,.171,2.19,.079,exterior);
    rod([x,.945,.93],[x*.92,.61,1.74],.068,exterior);
    rod([x,-.92,.92],[x*.92,-.82,1.74],.072,exterior);
    box(x*.94,-.065,1.716,.125,1.57,.077,exterior);
    box(x*.86,.23,.75,.07,.26,.11,'#778479');
    box(x*.88,.01,.934,.075,.18,.054,'#8b9985');
    const sx=side*.414;
    box(sx,-.33,.22,.69,.58,.22,fabric);
    box(sx,-.62,.35,.64,.15,.70,fabric);
    box(sx,-.68,1.066,.26,.16,.19,fabric);
    rod([x,.59,.89],[side*1.11,.73,1.00],.029,trim);
    box(side*1.141,.75,.997,.241,.091,.14,trim);
    box(side*1.141,.704,1.001,.209,.021,.121,'#81938d');
  }
  box(0,-.087,1.748,1.85,1.55,.073,exterior);
  box(0,.633,1.69,1.73,.088,.13,exterior);
  box(0,-.84,1.71,1.8,.12,.12,exterior);
  box(0,-.965,.12,1.83,.095,.9,trim);
  box(0,.91,.52,1.73,.48,.334,dash);
  box(0,.81,.848,1.76,.42,.047,'#596565');
  box(0,.65,.63,.44,.052,.20,'#3e4b4d');
  for(let i=0;i<5;i++)box(.128-i*.059,.614,.747,.018,.012,.015,i===1?'#bdab81':'#71898c');
  box(.409,.758,.854,.423,.177,.143,'#526465');
  const hub=[.436,.595,1.035];
  for(let i=0;i<18;i++){
    const a=2*Math.PI*i/18,b=2*Math.PI*(i+1)/18;
    const p=v=>[hub[0]+.192*Math.cos(v),hub[1]+.033*Math.sin(v),hub[2]+.182*Math.sin(v)];
    rod(p(a),p(b),.020,'#3e4f50',6);
  }
  rod([.304,.579,1.012],[.568,.589,1.012],.026,'#46585b',6);
  rod([hub[0],hub[1],.875],hub,.049,'#46585b',7);
  box(.0,-.08,.142,.139,.281,.28,'#5c6b68');
  rod([.0,.032,.431],[.006,.10,.58],.027,'#535f61');
  box(.006,.098,.577,.073,.068,.041,'#6f7d76');
  // The rear-view mirror keeps the cut readable; it reflects city colour
  // without rendering a second world or inventing a new witness.
  rod([0,.594,1.700],[0,.595,1.591],.022,dash,6);
  box(0,.587,1.531,.277,.061,.083,dash);
  box(0,.553,1.539,.254,.016,.066,'#788b8a');
}
function drawDramaPickupTraffic(mesh,frame){
  const u=frame.time-frame.scene.start;
  for(let i=0;i<3;i++){
    const p=((u*.39+i*.34)%1),x=-1.239+.193*p,z=1.034+i*.021;
    mesh.quad([x,.691,z],[x+.018,.691,z],[x+.012,.691,z+.017],[x-.005,.691,z+.012],i===1?'#c9ad81':'#a4b5a1');
  }
  for(let i=0;i<9;i++){
    const y=23+i*8-((u*4.35+61)%72);
    mesh.box(0,y,-.184,.083,3.42,.013,'#c5b795');
    for(const side of [-1,1]){
      const x=side*(6.0+(i%3)*.47);
      mesh.box(x,y,-.18,2.3,5.5,.16,'#788781');
      mesh.box(x+side*.54,y,-.14,.098,.098,2.85,'#768684');
      mesh.box(x+side*.36,y,2.69,.41,.17,.1,'#cabd96');
      if(i%2===0){
        mesh.box(x+side*2.8,y,-.16,3.6,4.9,3.6+(i%3)*.5,i%3===0?'#879592':'#8c9388');
        mesh.box(x+side*1.01,y,.22,.075,2.30,1.80,'#6b8386');
        mesh.box(x+side*1.14,y,1.9,.38,2.72,.14,'#9b907d');
      }
    }
  }
}
const DRAMA_BRIEFING_MARKS={manager:[0,3.31,.069],napha:[-1.88,.94,.068],
  mala:[1.88,.94,.068],document:[.11,2.616,.891]};
function buildDramaBriefingRoom(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const wall='#a8aa9c',wood='#816f5f',dark='#515454',trim='#aeb6ad';
  box(0,.9,-.15,13.5,11.9,.152,'#a3ab9e');
  box(0,-5.0,0,13.3,.23,4.11,wall);
  box(-6.6,.9,0,.21,11.9,4.11,wall);
  box(6.6,.9,0,.21,11.9,4.11,wall);
  box(0,6.67,0,13.3,.22,4.11,wall);
  box(0,.9,3.98,13.3,11.94,.15,'#c2c2b3');
  // Daytime skyline behind passing blinds. No city addresses or real records.
  box(0,6.516,.80,9.20,.04,2.53,'#a1b5bb');
  for(let i=0;i<12;i++){
    const x=-4.14+i*.745,h=.51+(i%4)*.39;
    box(x,6.480,.87,.48+(i%3)*.08,.012,h,i%2?'#7d99a4':'#8da8b0');
    for(let k=1;k<h/.17;k++)box(x,6.467,.93+k*.17,.24,.007,.04,'#b3bbb2');
  }
  for(const x of [-4.66,-2.30,0,2.30,4.66])box(x,6.439,.78,.074,.04,2.61,trim);
  for(const z of [.76,1.7,3.35])box(0,6.430,z,9.3,.059,.10,trim);
  for(const x of [-2.64,2.64])box(x,.94,3.90,.46,3.8,.06,'#dbe1d2');
  // Table and side shelving, rails don't intrude into the front/reverse angles.
  box(0,1.41,.793,2.64,2.87,.097,wood);
  box(0,1.41,.72,2.39,2.58,.076,dark);
  for(const x of [-1.09,1.09])for(const y of [.17,2.62])box(x,y,.008,.116,.146,.715,dark);
  for(const x of [-1.67,1.67]){
    box(x+Math.sign(x)*.19,.91,.467,.54,.61,.095,'#798480');box(x+Math.sign(x)*.43,.91,.55,.08,.54,.57,'#7d8884');
    for(const u of [-.20,.20])for(const v of [-.22,.22])box(x+u,.91+v,.017,.055,.064,.47,dark);
  }
  box(0,3.33,.467,.67,.64,.097,'#798480');
  box(0,3.61,.55,.64,.09,.58,'#7d8884');
  for(const x of [-.24,.24])for(const y of [3.08,3.57])box(x,y,.02,.065,.070,.45,dark);
  const [fx,fy,fz]=DRAMA_BRIEFING_MARKS.document;
  box(fx,fy,fz,.46,.30,.022,'#667c7b');
  box(fx-.006,fy,.911,.413,.26,.014,'#e4ddc4');
  for(let j=0;j<6;j++)box(fx+.013,fy+.077-j*.027,.928,.21+(j%3)*.026,.004,.001,'#9d947f');
  for(const side of [-1,1]){
    const x=side*6.465;
    box(x,1.04,1.87,.086,2.37,1.07,'#756a5b');
    box(x-side*.057,1.04,1.932,.056,2.22,.947,side<0?'#a1ae9e':'#9ba6ac');
    mesh.tri([x-side*.091,.08,1.96],[x-side*.091,2.11,1.96],[x-side*.091,1.43,2.67],'#7e9d9c');
    mesh.tri([x-side*.093,.50,1.96],[x-side*.093,2.11,1.96],[x-side*.093,1.88,2.38],'#80948b');
    box(x-side*.50,4.22,.02,.63,.61,.57,'#849386');
    mesh.cylinder([x-side*.50,4.22,.58],[x-side*.47,4.22,1.38],.050,'#637969',6,.027);
    mesh.ellipsoid(x-side*.49,4.24,1.33,.41,.43,.41,'#718c70',6);
    mesh.ellipsoid(x-side*.61,4.08,1.04,.34,.28,.30,'#809775',5);
  }
  for(const x of [-4.86,4.86]){
    box(x,5.67,.004,1.30,.55,.98,wood);box(x,5.66,.974,1.36,.59,.075,dark);
    for(let i=0;i<4;i++)box(x-.43+i*.29,5.666,1.055,.14,.27,.31+(i%3)*.051,'#8e978d');
  }
}

function drawDramaBriefingFolder(mesh,frame){
  const h=frame.props?.find(p=>p.id==='inheritance-terms');
  if(!h)return;
  const [x,y]=h.point,a=h.angle||0;
  const point=(u,v,d=0)=>[x-.222+u*Math.cos(a)-d*Math.sin(a),y+v,.941+u*Math.sin(a)+d*Math.cos(a)];
  const face=(u0,v0,u1,v1,col,d)=>mesh.quad(point(u0,v0,d),point(u1,v0,d),point(u1,v1,d),point(u0,v1,d),col);
  face(0,-.148,.448,.148,'#809393',.004);
  face(.07,-.058,.379,.064,'#bcaf93',.005);
  for(let i=0;i<4;i++)face(.136+i*.048,.008,.165+i*.048,.018,'#767769',.006);
  mesh.quad(point(.448,-.148,0),point(.448,.148,0),point(.448,.148,.004),point(.448,-.148,.004),'#608582');
}

function buildDramaOfficeHall(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const wall='#afad9e',panel='#8a9b96',slate='#c0c4b2',trim='#728883';
  box(0,1,-.15,12.5,13.0,.152,'#a5b2ac');
  for(let i=-2;i<5;i++){
    const y=i*1.84+.55;
    mesh.quad([-6.12,y,.008],[6.12,y,.008],[6.12,y+.026,.008],[-6.12,y+.026,.008],'#839693');
  }
  box(0,-5.37,0,12.3,.22,4.0,wall);
  box(0,7.35,0,12.3,.22,4.0,wall);
  box(-6.04,1,0,.20,12.70,4.0,wall);
  box(6.04,1,0,.20,12.70,4.0,wall);
  box(0,1,3.91,12.3,13,.16,slate);
  // Private room door stays shut, with a sealed threshold behind both actors.
  box(0,-5.23,.018,2.82,.17,2.79,'#637975');
  for(const x of [-.655,.655]){
    box(x,-5.125,.104,1.21,.09,2.58,'#929b86');
    box(x+.31,-5.066,1.05,.08,.064,.28,'#5e6860');
    box(x,-5.071,1.97,.49,.024,.41,'#8ba2a1');
  }
  box(0,-5.035,2.94,.78,.051,.27,'#a9b3aa');
  for(const x of [-4.45,4.45]){
    box(x,-5.205,.101,2.39,.086,2.88,slate);
    box(x,-5.154,.8,2.36,.036,.17,trim);
  }
  // Windows toward an everyday Bangkok skyline, above the private exchange.
  box(0,7.209,.74,10.15,.044,2.63,'#b4c4bf');
  for(let i=0;i<12;i++){
    const x=-4.55+.81*i,w=.54+(i%3)*.054,h=.35+((i*3)%7)*.292;
    box(x,7.17,.82,w,.014,h,['#859ea5','#849aa1','#98acaa'][i%3]);
    for(let j=1;j<h/.27;j++)box(x,7.154,.86+j*.246,w*.61,.008,.061,'#a4b6b3');
  }
  for(const x of [-5.12,-2.58,0,2.58,5.12])box(x,7.122,.72,.093,.072,2.71,trim);
  for(const z of [.65,1.79,3.34])box(0,7.108,z,10.34,.093,.090,trim);
  for(const x of [-4.41,4.41]){
    box(x,5.86,.02,.67,.64,.59,panel);
    mesh.cylinder([x,5.86,.60],[x,5.83,1.49],.054,'#6d8379',6);
    mesh.ellipsoid(x,5.86,1.45,.42,.35,.47,'#758d76',7);
    mesh.ellipsoid(x+.12,5.76,1.79,.37,.31,.33,'#82947a',6);
  }
  for(const y of [-2.65,1.29,5.04])box(0,y,3.847,2.68,.42,.065,'#e6e3ce');
}
const DRAMA_CAFE_MARKS={lada:[-.83,1.12,.070],ploen:[.83,1.12,.070],report:[.05,1.14,.803]};
function buildDramaBangkokCafe(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const c=['#a9ad9c','#aea98e','#a6a792','#b4a887'],wood='#806a53',rim='#8d998a';
  box(0,.9,-.16,10.1,10.38,.161,'#bdad91');
  const floor=(x,y,x1,y1,p)=>mesh.quad([x,y,.005],[x1,y,.005],[x1,y1,.005],[x,y1,.005],p);
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)floor(i*1.36,j*1.42-.18,i*1.36+1.34,j*1.42+1.22,c[((i+j)%4+4)%4]);
  box(0,-4.16,0,10.05,.20,3.93,'#c0b6a4');
  box(0,5.84,0,10.05,.20,3.93,'#c0b6a4');
  box(-4.99,.90,0,.20,10.05,3.93,'#c1b4a0');
  box(4.99,.90,0,.20,10.05,3.93,'#c1b4a0');
  box(0,.9,3.84,10.18,10.25,.15,'#d4c9b6');
  box(0,5.71,.48,8.73,.057,2.84,'#abb9b6');
  // Shophouse silhouettes on the opposite pavement. No references to real shops.
  for(let i=0;i<9;i++){
    const x=-4.06+i*1.014,top=1.42+(i%3)*.34;
    box(x,5.664,.57,.80,.032,top,['#919b8d','#ad9d88','#83969b'][i%3]);
    box(x,5.638,.72,.41,.019,.47,'#8c9d94');
    box(x,5.611,1.36,.68,.013,.117,['#ab8c79','#bda37e','#79938b'][i%3]);
  }
  for(const x of [-4.44,-2.23,0,2.23,4.44])box(x,5.56,.44,.072,.119,2.95,'#798b87');
  for(const z of [.40,1.31,3.35])box(0,5.55,z,8.89,.14,.091,'#7f908b');
  // Delivery counter behind the main table, pastry shelf, simple menu boards.
  box(3.58,3.48,.031,1.88,1.33,1.10,wood);
  box(3.58,3.48,1.129,2.01,1.44,.069,'#97836a');
  box(3.93,3.58,1.222,1.06,.53,.39,'#798e89');
  box(3.92,3.297,1.25,.974,.081,.302,'#879d98');
  box(3.28,5.535,2.44,2.68,.088,.811,'#687a73');
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)box(2.36+i*.59,5.480,2.56+j*.145,.38-i*.04,.016,.019,'#cac2a2');
  // Seating and visible pages near the lens; both cast marks remain clear.
  box(0,1.12,.742,1.06,1.12,.062,wood);
  for(const x of [-.43,.43])for(const y of [.68,1.55])box(x,y,.01,.086,.085,.733,wood);
  for(const [x,y,sgn] of [[-.91,1.12,-1],[.91,1.12,1],[-2.84,3.76,-1],[2.36,-1.70,1]]){
    box(x,y,.478,.46,.51,.068,'#829589');box(x+sgn*.231,y,.531,.065,.49,.51,'#7e8e82');
    for(const dx of [-.16,.16])for(const dy of [-.185,.185])box(x+dx,y+dy,.02,.043,.042,.45,rim);
  }
  for(const [x,y] of [[-.35,1.4],[.32,.86]]){
    mesh.cylinder([x,y,.806],[x,y,.834],.125,'#c8bda6',10);
    mesh.cylinder([x,y,.833],[x,y,.97],.072,'#e0cba9',10,.078);
  }
  for(const [x,y] of [[-.34,1.6],[3.27,3.48]]){
    mesh.cylinder([x,y,2.88],[x,y,3.894],.016,'#6c7a71',6);
    mesh.cylinder([x,y,2.71],[x,y,2.93],.285,'#b8996d',10,.12);
  }
}

function drawDramaCafeReport(mesh,frame){
  const item=frame.props?.find(p=>p.id==='annual-report');
  if(!item)return;
  const [x,y,z]=item.point;
  mesh.box(x,y,z,.384,.426,.023,'#7d8a80');
  mesh.box(x+.013,y-.008,z+.023,.347,.378,.011,'#e2dcc4');
  mesh.box(x-.003,y+.096,z+.035,.215,.061,.003,'#a1ada1');
  for(let j=0;j<5;j++)mesh.box(x+.009,y+.019-j*.034,z+.036,.213+(j%3)*.024,.009,.002,'#98937d');
  // Abstract bars instead of real company figures or names.
  for(let j=0;j<3;j++)mesh.box(x-.119+j*.029,y-.05+(j%2)*.014,z+.037,.016,.075+(j%2)*.022,.003,'#8e9e92');
}

const DRAMA_LODGING_MARKS={lada:[-.81,1.01,.064],ploen:[.91,1.02,.068],photo:[-.20,1.16,.747]};
function buildDramaLodging(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const wall='#c0b49b',green='#879a88',wood='#92775a',pale='#c0c3a4';
  box(0,.68,-.14,8.74,8.8,.141,'#b2aa94');
  for(const x of [-4.25,4.25])box(x,.68,0,.19,8.61,3.54,wall);
  for(const y of [-3.60,4.94])box(0,y,0,8.72,.19,3.54,wall);
  box(0,.68,3.46,8.8,8.8,.15,'#c1baa7');
  // A simple bed and frosted window: a stopgap room rather than another mansion.
  box(-2.40,3.07,.050,1.28,2.24,.323,green);
  box(-2.40,3.07,.371,1.25,2.21,.204,'#d0ceb5');
  box(-2.40,2.73,.58,1.26,1.53,.076,'#9ea998');
  box(-2.39,3.89,.584,.93,.48,.148,pale);
  box(-2.4,4.20,.249,1.41,.105,.66,wood);
  box(1.9,4.826,1.15,3.31,.071,1.65,'#a1b4b4');
  for(const [x,w,h] of [[.54,.45,.43],[1.13,.51,.74],[1.92,.72,.57],[2.71,.51,.88],[3.25,.46,.65]])box(x,4.774,1.21,w,.021,h,'#849c9e');
  for(const x of [.22,1.92,3.58])box(x,4.74,1.11,.08,.08,1.76,wood);
  for(const z of [1.10,1.93,2.84])box(1.87,4.728,z,3.42,.105,.081,wood);
  box(-2.89,-3.47,.06,1.46,.088,2.51,'#817d6f');
  box(-2.89,-3.414,.126,1.29,.032,2.30,'#a59476');
  box(-2.39,-3.382,1.02,.09,.075,.042,'#b6a987');
  box(2.82,3.38,.018,.72,.62,.60,wood);
  box(2.82,3.39,.618,.77,.66,.055,'#9a8470');
  mesh.cylinder([2.83,3.42,.682],[2.83,3.42,1.03],.023,'#8a967f',7);
  mesh.cylinder([2.83,3.42,1.00],[2.83,3.42,1.17],.201,'#d0bd96',12,.107);
  for(const [x,y,side] of [[-.94,1.015,-1],[.99,1.03,1]]){
    box(x,y,.462,.55,.57,.084,green);box(x+side*.25,y,.52,.075,.58,.56,green);
    for(const dx of [-.20,.20])for(const dy of [-.22,.22])box(x+dx,y+dy,.008,.053,.050,.456,wood);
  }
  box(.013,1.14,.693,1.12,1.01,.053,wood);
  for(const x of [-.443,.443])for(const y of [.75,1.53])box(x,y,.02,.077,.091,.672,wood);
  // Closed articles stay in a separate pile so the prop in Lada's hand reads.
  for(const [i,color] of ['#e0d4b4','#a6a23c','#c6b994'].entries())
    box(.225+i*.008,1.42,.749+i*.009,.35,.265,.008,color,-.04);
}
function drawDramaLodgingPhoto(mesh,frame){
  const p=frame.props?.find(h=>h.id==='staff-photo');
  if(!p)return;
  const [x,y,z]=p.point,tip=p.angle||0;
  const point=(u,v,d=0)=>[x+u,y+v*Math.cos(tip)-d*Math.sin(tip),z+v*Math.sin(tip)+d*Math.cos(tip)];
  const area=(u0,v0,u1,v1,col,d)=>mesh.quad(point(u0,v0,d),point(u1,v0,d),point(u1,v1,d),point(u0,v1,d),col);
  area(-.160,-.114,.160,.114,'#dfd1aa',.003);area(-.142,-.080,.142,.099,'#919d91',.004);
  // Abstract silhouettes sufficient to read "staff group" without real images.
  for(let i=0;i<5;i++){
    const u=-.11+i*.053,head=.030+((i*3)%4)*.010;
    area(u-.020,-.053,u+.021,head-.009,i%2?'#6e8278':'#837f71',.005);
    area(u-.012,head-.003,u+.012,head+.019,'#bdb19e',.006);
  }
}
const DRAMA_WORKSHOP_MARKS={serm:[.90,1.26,.004],ploen:[-.88,1.19,.004],log:[.09,1.24,.851]};
function buildDramaWorkshop(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const metal='#778782',wood='#897254',shadow='#636957',water='#668c90';
  mesh.quad([-68,-18,-.32],[68,-18,-.32],[68,15,-.32],[-68,15,-.32],water);
  mesh.box(0,.88,-.31,12.43,9.2,.312,'#8e9381');
  const roof=[
    [-5.95,-3.91,3.1],[0,-3.91,4.20],[5.95,-3.91,3.1],
    [-5.95,5.39,3.1],[0,5.39,4.20],[5.95,5.39,3.1]
  ];
  mesh.quad(roof[0],roof[1],roof[4],roof[3],'#7c8d82');mesh.quad(roof[1],roof[2],roof[5],roof[4],'#788a82');
  for(const x of [-5.57,5.57])for(const y of [-3.47,.84,4.95])box(x,y,.018,.17,.16,3.18,metal);
  for(const x of [-5.48,5.48])box(x,.88,3.04,.19,8.52,.128,metal);
  for(const y of [-3.13,1.1,4.66])box(0,y,3.12,11.11,.21,.135,metal);
  box(-5.69,.94,.04,.14,8.2,2.89,'#a4a18b');
  for(const y of [-2.81,-1.18,.41,2.10,3.70])box(-5.608,y,.04,.061,.10,2.87,wood);
  for(const x of [-3.90,3.90])box(x,-3.55,.065,3.18,.12,2.86,'#a6a18a');
  // Far bank is a layered horizon beyond the workshop, not an exact address.
  buildDramaBangkokSkyline(mesh,78,false);
  for(let n=0;n<12;n++){
    const x=-31+n*5.55;box(x,18.72,-.16,4.51,5.0,2.81+(n%3)*.68,n%2?'#a89c84':'#959e96');
    box(x,16.20,.79,1.81,.068,1.26,'#768d87');
  }
  // Parked shallow boat at the repair bay under its own stands.
  const rim=(x,y,z)=>[x-3.66,y+1.82,z];
  for(const side of [-1,1]){
    mesh.quad(rim(-.30,2.43,.52),rim(side*.69,1.40,.57),rim(side*.64,-1.74,.55),rim(0,-2.26,.56),'#699082');
    mesh.quad(rim(0,2.31,.24),rim(side*.43,1.60,.23),rim(side*.41,-1.64,.23),rim(0,-2.20,.30),'#758d7c');
    for(const y of [1.32,-1.37])box(-3.66+side*.411,1.82+y,.013,.37,.49,.245,shadow);
  }
  for(const y of [.65,2.0,3.18])box(-3.66,y,.499,1.01,.17,.071,wood);
  // Workbench and slim shelf: the story ledger has a distinct paper silhouette.
  box(0,1.23,.794,1.18,1.04,.055,wood);
  for(const x of [-.47,.47])for(const y of [.82,1.62])box(x,y,.017,.087,.085,.776,shadow);
  box(0,1.22,.846,.78,.62,.012,'#a58e6b');
  for(const x of [2.87,3.45])box(x,3.15,.029,.63,.59,.53,'#8c8f79');
  box(3.55,3.18,.581,.60,.65,.046,'#a6a591');
  for(const y of [2.72,3.58]){
    mesh.cylinder([4.31,y,.04],[4.31,y,.64],.273,'#909e87',9,.30);
    mesh.cylinder([4.31,y,.16],[4.31,y,.21],.287,'#6f8580',9);
  }
}

function drawDramaWorkshopLedger(mesh,frame){
  const obj=frame.props?.find(p=>p.id==='workshop-ledger');
  if(!obj)return;
  const [x,y,z]=obj.point;
  mesh.box(x,y,z,.545,.346,.012,'#7d8170');
  for(const s of [-1,1]){
    mesh.box(x+s*.126,y,z+.012,.246,.318,.014,'#d4c3a0');
    for(let j=0;j<6;j++)mesh.box(x+s*.118,y+.108-j*.042,z+.027,.176+(j%2)*.023,.009,.003,'#a39679');
  }
  mesh.box(x,y,z+.026,.018,.318,.007,'#bdab87');
  mesh.box(x+.142,y-.014,z+.031,.172,.016,.003,'#ad8157');
}

function buildDramaRecordsHall(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const wall='#a6b9b1',band='#839f9b',grey='#c8cfc1',metal='#829290',cyan='#749291';
  box(0,1.95,-.15,9.40,15.9,.152,'#a5b9b0');
  box(0,1.95,3.41,9.46,15.9,.152,grey);
  for(const x of [-4.56,4.56]){
    box(x,1.95,.001,.183,15.79,3.43,wall);
    box(x-Math.sign(x)*.111,1.95,.82,.061,15.66,.132,band);
    for(const y of [-3.23,.40,4.28,8.11]){
      box(x-Math.sign(x)*.135,y,.026,.108,1.44,2.42,'#7d9b94');
      box(x-Math.sign(x)*.195,y,.11,.063,1.27,2.27,'#a9bfb3');
      box(x-Math.sign(x)*.231,y+.18,1.51,.021,.27,.53,'#829d9c');
      box(x-Math.sign(x)*.237,y+.45,1.02,.046,.085,.079,metal);
    }
  }
  box(0,-5.84,.005,9.37,.20,3.43,wall);
  box(0,9.86,.005,9.36,.20,3.43,wall);
  // Opaque counter shutters protect the off-screen patients' records.
  box(.86,9.69,.87,4.24,.112,1.92,cyan);
  box(.86,9.608,1.054,4.14,.051,1.64,'#90a7a0');
  for(const x of [-1.24,.85,2.96])box(x,9.562,1.05,.042,.059,1.67,metal);
  box(.86,9.536,1.03,4.26,.119,.062,'#819b94');
  box(.86,9.542,2.77,1.55,.053,.23,'#aab8aa');
  for(let i=0;i<6;i++)box(.34+i*.188,9.511,2.84,.108,.013,.025,'#78958b');
  for(const y of [-2.87,.9,4.5,8.07])box(0,y,3.34,2.06,.48,.065,'#dde3d4');
  for(const i of [0,1,2]){
    const x=-3.36+i*.57,y=5.10;
    box(x,y,.472,.49,.49,.086,'#81968d');
    box(x,y+.22,.537,.47,.076,.49,'#8ea59b');
    for(const d of [-.172,.172])box(x+d,y,.016,.065,.061,.46,metal);
  }
  box(-.61,1.97,.011,.128,.17,1.19,metal);
  box(-.61,1.97,1.18,.47,.07,.254,cyan);
  box(-.61,1.927,1.236,.325,.013,.071,'#b8c4b2');
}

function drawDramaEvidenceLedger(mesh,frame){
  const e=frame.props?.find(p=>p.id==='evidence-ledger');
  if(!e)return;
  const [x,y,z]=e.point;
  mesh.box(x,y,z,.43,.32,.019,'#7a8172');
  mesh.box(x+.013,y,z+.018,.392,.29,.022,'#cabc9e');
  mesh.box(x,y,z+.040,.422,.31,.009,'#79897a');
  mesh.box(x-.006,y+.033,z+.05,.23,.069,.004,'#b8b18e');
  for(let i=0;i<5;i++)mesh.box(x-.101+i*.050,y+.028,z+.055,.035,.008,.003,'#888367');
  const p=frame.props?.find(q=>q.id==='appointment-paper');
  if(p){
    const [a,b,c]=p.point;
    mesh.box(a,b,c,.26,.341,.008,'#d9cfab',.13);
    for(let i=0;i<5;i++)mesh.box(a+.003,b+.098-i*.025,c+.01,.176,.010,.003,'#999477',.13);
  }
}
const DRAMA_DRESSING_MARKS={mala:[-.73,1.44,.066],teera:[1.04,.19,.004],paper:[-.32,1.77,.811]};
function buildDramaDressingRoom(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const wall='#b6aaa3',wood='#796d61',cloth='#9e9bab',metal='#899d9b';
  box(0,.81,-.148,9.7,8.4,.149,'#a99c8a');
  for(const x of [-4.76,4.76])box(x,.81,0,.196,8.41,3.68,wall);
  for(const y of [-3.36,4.97])box(0,y,0,9.61,.199,3.68,wall);
  box(0,.81,3.57,9.70,8.45,.15,'#c9beb0');
  box(-.5,2.15,.754,2.16,.8,.054,wood);
  box(-.5,2.23,.524,2.08,.61,.225,'#a19686');
  for(const x of [-1.39,.38])for(const y of [1.91,2.39])box(x,y,.016,.084,.084,.722,wood);
  box(-.58,2.56,.799,1.79,.068,1.37,'#8f8776');
  box(-.58,2.509,.89,1.61,.057,1.19,'#8eaaa8');
  box(-.58,2.473,.92,.044,.026,1.09,'#acb9ad');
  for(const x of [-1.17,.06]){
    box(x,2.39,.814,.142,.15,.12,'#8e9685');
    mesh.cylinder([x,2.39,.929],[x,2.39,1.18],.025,metal,8);
    mesh.cylinder([x,2.39,1.158],[x,2.39,1.33],.119,'#dfcba7',8,.071);
  }
  box(-.75,1.38,.479,.49,.50,.075,cloth);
  box(-.75,1.13,.54,.50,.061,.61,'#918b96');
  for(const x of [-.92,-.58])for(const y of [1.22,1.55])box(x,y,.019,.054,.054,.46,wood);
  box(-.32,1.77,.809,.494,.278,.011,'#dccdb0');
  box(-.079,1.739,.823,.069,.015,.017,'#807c79',.20);
  box(-3.53,4.17,.058,1.93,1.29,2.67,'#928475');
  for(const x of [-3.98,-3.06]){
    box(x,3.46,.131,.87,.067,2.49,'#a09280');
    box(x+.27,3.401,1.18,.061,.029,.162,metal);
  }
  box(2.33,4.83,.88,2.56,.054,2.34,'#9aaea7');
  for(const x of [1.10,2.30,3.60])box(x,4.769,.83,.069,.06,2.42,wood);
  box(2.33,4.739,1.48,2.60,.09,.069,wood);
  for(const x of [1.07,3.66])box(x,4.56,.48,.24,.224,2.85,'#9694a2');
  box(1.90,-3.236,.04,1.54,.092,2.67,'#8c8e81');
  box(1.9,-3.177,.115,1.40,.038,2.46,'#aaa086');
  box(2.39,-3.14,.99,.079,.09,.051,metal);
}

function buildDramaOfficeParking(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  b(0,1,-.15,21,19,.15,'#777a79');
  b(-5.8,5,.01,3.2,7,.11,'#aca99c');
  b(-6.89,7.2,.1,1.9,.20,3.5,'#9a9890');
  b(-6.89,7.07,.1,1.40,.045,2.49,'#656e72');
  b(-6.21,7.03,1.05,.09,.031,.19,'#aeb5ad');
  b(-5.38,2.5,0,.67,.67,3.54,'#9c9a8a');
  b(-5.38,2.5,.13,.69,.69,.23,'#a19159');
  b(-3.12,8.1,3.48,7.2,2.6,.25,'#939187');
  b(2.25,5.45,0,.53,.53,3.68,'#949388');
  b(4.56,7.44,3.49,10,4,.25,'#8b8a82');
  for(const x of [-2.7,.3,3.3,6.3,9.3])b(x,5.34,.002,.075,5.1,.008,'#b9b49e');
  for(const x of [-8,-2,4,9])b(x,10.18,0,3.68,.20,1.05,'#a7a79b');
  buildDramaRoadPickup(mesh,4.79,5.68,Math.PI);
  buildDramaBangkokSkyline(mesh,73,true);
}

function buildDramaPerfumeHall(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const metal='#73928a',stone='#a7ad9d';
  b(0,3,-.13,8.2,13,.13,'#c3c8bb');
  for(let j=0;j<12;j++)b(0,-2.6+j,0,8.05,.014,.008,'#a4aa9d');
  for(const x of [-3,-1,1,3])b(x,3,0,.014,12.25,.008,'#a5af9c');
  b(0,9.1,0,8.2,.16,3.35,'#959d8d');
  b(.46,9.00,.02,1.19,.10,2.21,'#677d76');
  b(.92,8.925,1.05,.13,.038,.032,'#aab5ad');
  b(-3.92,4.15,0,.18,9.82,3.25,'#a2aa98');
  b(3.92,4.15,0,.18,9.82,3.25,'#b2bcaa');
  b(-2.42,3.81,0,.24,6.11,3.14,stone);
  b(-1.91,.872,0,1.18,.22,3.14,stone);
  b(-1.34,1.05,.04,.064,.13,2.30,metal);
  b(-3.28,2.45,.0,.59,2.42,.91,'#959a88');
  for(let i=0;i<6;i++){
    const c=['#a8c3b1','#c9b995','#a1aaa4'][i%3];
    const y=1.55+i*.34;
    mesh.cylinder([-3.28,y,.91],[-3.28,y,1.028],.080,c,8);
    mesh.cylinder([-3.28,y,1.02],[-3.28,y,1.081],.037,'#807768',8);
  }
  for(const y of [-.42,1.65,4.33,7.15]){
    b(0,y,3.30,4.97,.13,.10,'#9ea995');
    b(.42,y,3.28,2.24,.078,.034,'#e1e4d2');
    b(3.78,y,.12,.16,.21,2.83,metal);
  }
  // Two softly coloured garments in the same sightline; never use a text prop
  // to explain the discrepancy before the mother actually speaks.
  b(3.62,5.4,1.87,.22,1.37,.044,metal);
  b(3.60,5.09,1.08,.12,.42,.58,'#979459');
  b(3.66,5.71,1.07,.12,.46,.65,'#5b8066');
}

function drawDramaDressingProps(mesh,frame){
  const obj=frame.props?.find(h=>h.id==='dressing-keepsake');
  if(!obj)return;
  const [x,y,z]=obj.point,f=obj.open||0,c='#675248';
  mesh.box(x,y,z,.33,.24,.028,c);
  mesh.box(x,y,z+.030,.254,.172,.006,'#c7d1bb');
  if(obj.gift){
    // The ring is a keepsake, not a clue to identity.
    for(let k=0;k<12;k++){
      const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
      mesh.cylinder([x+.039*Math.cos(a),y+.039*Math.sin(a),z+.042],
        [x+.039*Math.cos(b),y+.039*Math.sin(b),z+.042],.007,'#c2ab75',4);
    }
  }else{
    mesh.box(x,y-.023,z+.038,.071,.094,.004,'#605b61');
    mesh.box(x,y+.046,z+.038,.042,.043,.004,'#b8a689');
  }
  const r=.24,a=f*1.17,edge=[y+.12-r*Math.cos(a),z+.043+r*Math.sin(a)];
  mesh.quad([x-.165,y+.12,z+.043],[x+.165,y+.12,z+.043],[x+.165,...edge],[x-.165,...edge],c);
  const [u,v,w]=frame.props.find(h=>h.id==='dressing-documents').point;
  for(let i=0;i<3;i++)mesh.box(u+i*.006,v-i*.013,w+i*.008,.34,.205,.007,i===2?'#d9c4a2':'#a99576');
}

function buildDramaGreenhouse(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  const trim='#667d72',wall='#a5a58c',plaster='#c8c9a9';
  b(0,3,-.16,9.7,12.4,.16,'#c6c4ae');
  for(let x=-4.4;x<4.8;x+=.98)b(x,3,.001,.017,12.2,.008,'#a9aea0');
  for(let y=-2.75;y<9.1;y+=1.12)b(0,y,.001,9.59,.017,.008,'#a6ad9d');
  b(0,9.23,0,9.6,.18,.72,wall);
  b(0,9.28,3.18,9.7,.14,.16,trim);
  for(const x of [-4.65,-3.08,-1.54,0,1.54,3.08,4.65])b(x,9.2,.72,.075,.095,2.58,trim);
  for(const y of [-2.5,.8,4,7,9.2]){
    for(const x of [-4.62,4.62]){
      b(x,y,.055,.095,.11,3.25,trim);
      mesh.cylinder([x,y,3.23],[0,y,4.04],.058,trim,5);
    }
    b(0,y,3.22,9.4,.081,.088,trim);
  }
  // Pale reflection strips, not opaque panes across camera lines.
  b(-4.65,3.0,.03,.16,12.37,.66,wall);
  b(4.65,3.0,.03,.16,12.37,.66,wall);
  b(-4.64,3,2.29,.10,12.35,.06,trim);
  b(4.64,3,2.29,.10,12.35,.06,trim);
  for(const x of [-3.65,3.65])for(const y of [-1.1,1.1,3.5,5.8,8.15]){
    b(x,y,.038,1.32,1.62,.37,'#a49576');
    b(x,y,.394,1.14,1.45,.028,'#776b52');
    for(let k=0;k<3;k++){
      const u=x-.36+k*.34,v=y-.28+k*.24,h=.47+((k+(y>4?1:0))%3)*.18;
      mesh.cylinder([u,v,.41],[u,v,h+.40],.019,'#6b7853',5);
      mesh.ellipsoid(u,v,h+.25,.26,.26,.33,k%2?'#83996b':'#617e5e',7);
      mesh.ellipsoid(u+.12,v-.08,h+.39,.14,.16,.17,k%2?'#90a076':'#8b9870',6);
    }
  }
  b(0,2.25,.754,1.43,.76,.064,'#967b61');
  for(const x of [-.609,.609])for(const y of [2.0,2.52])b(x,y,.015,.081,.082,.74,'#86725d');
  b(0,2.36,.82,.51,.27,.033,'#baa789');
  // Vent support stays far behind the pair.
  b(2.63,9.16,2.60,2.34,.07,.06,trim);
  mesh.cylinder([2.49,8.31,2.05],[2.49,9.13,2.55],.022,trim,6);
  b(2.4,10.29,0,3.86,.50,1.08,plaster);
  buildDramaBangkokSkyline(mesh,63,true);
}

function drawDramaGreenhouseProps(mesh,frame){
  for(const q of frame.props||[])if(q.id==='drama-twin-portrait'){
    const [x,y,z]=q.point,c=q.dark?'#6e656f':'#899da0';
    mesh.box(x,y,z,.188,.061,.256,'#938369');
    mesh.box(x,y-.032,z+.017,.158,.013,.223,'#dccfb8');
    mesh.box(x,y-.040,z+.043,.086,.008,.087,c);
    mesh.box(x,y-.041,z+.118,.053,.008,.069,'#ad947d');
    mesh.box(x,y-.044,z+.177,.058,.008,.025,'#55565a');
  }
  const p=frame.props?.find(h=>h.id==='greenhouse-bottle');if(!p)return;
  const [x,y,z]=p.point;
  mesh.cylinder([x,y,z],[x,y,z+.111],.085,'#8faaa2',9,.073);
  mesh.cylinder([x,y,z+.11],[x,y,z+.146],.069,'#a0b1a4',9,.036);
  mesh.cylinder([x,y,z+.145],[x,y,z+.169],.037,'#a58e6d',9);
  mesh.box(x,y-.075,z+.025,.10,.013,.049,'#ddd1ad');
}

function buildDramaPerfumeArchive(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  b(0,2,-.13,8.95,10.02,.13,'#c0c1af');
  b(0,7.03,0,9.0,.17,3.31,'#aab7a7');
  b(-4.43,2,0,.14,10.08,3.29,'#a8af9d');
  b(4.43,2,0,.14,10.08,3.29,'#bec5b4');
  for(const y of [-1.8,.7,3.2,5.7])b(0,y,3.20,6.90,.125,.075,'#c1c9b8');
  b(0,2.49,.788,1.68,.81,.05,'#a1a193');
  for(const x of [-.67,.67])for(const y of [2.18,2.79])b(x,y,.015,.077,.077,.773,'#74867f');
  for(const x of [-2.61,2.61]){
    for(const side of [-1,1])b(x+side*1.025,6.59,.07,.092,.68,2.51,'#748b83');
    for(const z of [.48,1.14,1.79,2.48])b(x,6.59,z,2.12,.68,.063,'#82988d');
    for(let i=0;i<8;i++)for(const z of [.543,1.203,1.853]){
      const color=['#a68f75','#b9a588','#969b85','#8f8b83'][(i+(z>.9?2:0))%4];
      b(x-.86+i*.24,6.50,z,.184,.51,.42,color);
      b(x-.86+i*.24,6.231,z+.23,.11,.021,.07,'#d1cab2');
    }
  }
}

function buildDramaPrivateHall(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  b(-3.8,2,-.12,8.45,9.64,.12,'#adb8ac');
  b(4.57,2,-.12,6.54,8.62,.12,'#aea38f');
  b(.475,2,0,.24,10.1,3.25,'#979f93');
  b(-7.96,2,0,.14,9.65,3.23,'#a5ab9c');
  b(-3.78,6.79,0,8.43,.12,.82,'#9ba69b');
  for(let i=0;i<7;i++)b(-7.58+i*1.13,6.72,.82,.053,.067,2.42,'#7e948d');
  for(const y of [-1,1.5,4])b(-3.8,y,3.12,8.12,.088,.075,'#bdc3b1');
  b(-2.6,2.38,0,.015,8.2,.008,'#909c90');
  b(-4.91,2.38,0,.015,8.2,.008,'#909c90');
  // The hall door remains closed throughout. It does not cover the performer.
  b(.335,3.29,0,.047,1.17,2.46,'#817a6c');
  b(.296,2.88,1.03,.042,.17,.039,'#b5b5a3');
  b(7.80,2,0,.16,8.62,3.25,'#b4a898');
  b(4.64,6.23,0,6.2,.13,.80,'#b4ae9d');
  for(const x of [2.14,3.76,5.45,7.10])b(x,6.23,.8,.062,.075,2.38,'#8d998e');
  b(6.80,4.67,.45,1.23,1.41,.088,'#9c8b7f');
  b(6.80,5.35,.47,1.23,.073,.65,'#968878');
  b(6.70,4.22,.08,.09,.08,.40,'#786b5f');
  b(7.13,4.22,.08,.09,.08,.40,'#786b5f');
  buildDramaBangkokSkyline(mesh,60,true);
}

function drawDramaArchiveNoticeProps(mesh,frame){
  for(const p of frame.props||[]){
    if(p.id==='family-archive-folder'){
      const [x,y,z]=p.point;
      mesh.box(x,y,z,.50,.33,.032,'#a58c6d');
      mesh.box(x+.015,y+.015,z+.033,.415,.267,.013,'#ded0ac');
      mesh.box(x+.17,y-.095,z+.047,.102,.064,.003,'#bda681');
      if(p.name==='สำเนารายชื่อผู้เข้าประชุม'){
        // Legible as an old list in close-up; no real names or identifying data.
        for(let i=0;i<4;i++){
          mesh.box(x-.061,y+.060-i*.037,z+.047,.201-i*.012,.007,.003,'#a49986');
          mesh.box(x+.091,y+.060-i*.037,z+.047,.055,.007,.003,'#b3a68d');
        }
      }
    }else if(p.id==='drama-twin-tag'){
      const [x,y,z]=p.point;
      mesh.box(x,y,z,.269,.113,.022,p.ochre?'#a98b69':'#668383');
      mesh.box(x,y,z+.022,.22,.075,.005,'#ded2ae');
      for(const dx of [-.051,.009,.062])mesh.box(x+dx,y,z+.027,.031,.006,.002,'#928775');
    }else if(p.id==='drama-staff-note'){
      const [x,y,z]=p.point;
      mesh.box(x,y,z,.367,.025,.466,'#cfc5a4');
      for(let i=0;i<6;i++)mesh.box(x-.02,y-.013,z+.073+i*.05,.20+(i%2)*.037,.005,.007,'#9a9d81');
    }else if(p.id==='drama-empty-ribbon'){
      const [x,y,z]=p.point;
      mesh.box(x,y,z,.26,.087,.026,'#3d3a3a');
      mesh.box(x-.101,y-.048,z+.005,.045,.072,.019,'#4f4847');
    }else if(p.id==='drama-garden-ring'){
      const [x,y,z]=p.point;
      for(let k=0;k<10;k++){
        const a=k*Math.PI/5,b=(k+1)*Math.PI/5;
        mesh.cylinder([x+.038*Math.cos(a),y+.038*Math.sin(a),z],
          [x+.038*Math.cos(b),y+.038*Math.sin(b),z],.006,'#c1a875',4);
      }
    }else if(p.id==='drama-device'){
      const [x,y,z]=p.point;
      if(p.flat){
        mesh.box(x,y,z,.116,.202,.026,'#474d50');
        mesh.box(x,y,z+.026,.096,.178,.006,'#9bbdc3');
        mesh.box(x,y-.065,z+.032,.071,.009,.002,'#c9dad1');
      }else{
        const angle=p.rotation||0,side=distance=>[x+Math.sin(angle)*distance,y-Math.cos(angle)*distance];
        mesh.box(x,y,z,.102,.054,.177,'#474d50',angle);
        mesh.box(...side(.029),z+.015,.085,.009,.148,p.lit?'#9bbdc3':'#657477',angle);
        mesh.box(...side(.035),z+.093,.062,.008,.024,'#bfd0c7',angle);
      }
    }
  }
}

function buildDramaCompanyStairs(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  b(0,1.05,-.16,9.55,7.05,.16,'#a7ada5');
  for(let i=0;i<6;i++){
    const y=2.20+i*.34,z=.15*(i+1);
    b(0,y,.001,4.41,.348,z-.001,i%2?'#a9ada2':'#b6b9ac');
    b(0,y-.167,z-.024,4.39,.028,.024,'#737c76');
  }
  b(0,6.66,-.08,9.58,5.18,.98,'#b9bcad');
  b(0,9.30,.90,9.60,.18,2.85,'#a2aea4');
  b(-4.68,3.42,0,.17,11.89,3.90,'#aaa99d');
  b(4.68,3.42,0,.17,11.89,3.90,'#b9b8ab');
  b(1.98,8.94,.90,2.19,.39,2.48,'#819591');
  b(1.98,8.72,.91,1.82,.079,2.28,'#8d9b93');
  b(1.43,8.661,1.96,.17,.054,.052,'#c0bbb0');
  b(-2.06,8.97,1.2,2.65,.13,2.06,'#b4c9c7');
  for(const x of [-3.30,-2.04,-.79])b(x,8.889,1.2,.058,.044,2.06,'#82928a');
  // A side handrail never cuts across the two speaking marks.
  for(const x of [-2.26,2.26]){
    mesh.cylinder([x,1.96,.97],[x,4.29,1.89],.043,'#7d8985',7);
    for(let i=0;i<3;i++){
      const y=2.3+i*.81,z=.15*(1+i*2);
      mesh.cylinder([x,y,z],[x,y,z+.96],.024,'#82928d',6);
    }
  }
  buildDramaBangkokSkyline(mesh,59,true);
}

function buildDramaFlowerShop(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  b(0,3,-.13,12.64,12.8,.13,'#ada894');
  b(0,-3.93,-.12,13.9,2.9,.12,'#7d8581');
  b(0,-2.66,.002,12.94,.09,.088,'#a3a08c');
  b(.0,6.8,0,12.28,.22,.86,'#a6a38a');
  for(const x of [-4.28,-2.26,2.23,4.20])b(x,6.82,.86,.25,.29,.89,'#a6997f');
  for(const x of [-4.1,4.1])b(x,3.88,0,.13,.13,2.65,'#71594a');
  for(let i=0;i<8;i++)
    b(-3.63+i*1.035,3.59,2.52,1.035,3.05,.085,i%2?'#a99373':'#c0ac91');
  b(-1.14,4.48,.761,2.46,.87,.07,'#927654');
  for(const x of [-2.15,-.12])for(const y of [4.14,4.79])b(x,y,.02,.10,.12,.723,'#80664e');
  for(let i=0;i<9;i++){
    const side=i<6?-1:1,j=i<6?i:i-6;
    const x=side===-1?-1.84+j*.26:2.69+j*.43,y=side===-1?4.72:4.2+j*.49,z=side===-1?.836:.06;
    const hue=['#d8c2a1','#e0d1b0','#cdaa9b','#a496a3'][i%4];
    mesh.cylinder([x,y,z],[x,y,z+.20+(i%3)*.065],.116,'#9a997a',7,.136);
    for(const k of [-1,0,1]){
      const xx=x+k*.076,yy=y+.043*k,z1=z+.33+(i%3)*.084;
      mesh.cylinder([x,y,z+.19],[xx,yy,z1],.010,'#788260',5);
      mesh.ellipsoid(xx,yy,z1,.060,.056,.063,hue,6);
    }
  }
  b(-4.8,8.29,0,1.18,1.1,3.11,'#afa18b');
  b(3.83,9.28,0,2.57,.33,1.2,'#9da394');
  buildDramaBangkokSkyline(mesh,64,false);
}

function buildDramaLiftHall(mesh){
  buildDramaOfficeHall(mesh);
  for(const x of [-.64,.64]){
    mesh.box(x,-4.98,.08,1.255,.076,2.62,'#919e9f');
    mesh.box(x,-4.931,.16,1.018,.021,2.36,'#a7b2b0');
  }
  mesh.box(0,-4.901,2.86,.57,.045,.224,'#697c7a');
  for(const x of [-.105,0,.105])mesh.box(x,-4.872,2.96,.054,.016,.034,'#c3d0a9');
  mesh.box(1.66,-4.92,1.11,.14,.07,.31,'#748989');
  mesh.box(1.655,-4.876,1.269,.065,.014,.036,'#bec69e');
}

function buildDramaRearGarden(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  b(0,2,-.11,12.5,12.2,.11,'#7c8b6f');
  b(0,2,-.003,4.86,9.24,.008,'#a5a290');
  b(0,7.14,.004,12.4,.22,.69,'#8e9280');
  b(0,7.08,.69,12.4,.21,.075,'#aeb0a0');
  b(0,2.38,.772,1.54,.75,.052,'#8d7964');
  for(const x of [-.62,.62])for(const y of [2.09,2.67])b(x,y,.011,.081,.095,.754,'#6b645a');
  for(const x of [-4.75,4.75])for(const y of [-1.35,1.25,4.18,6.43]){
    b(x,y,.004,2.21,1.35,.275,'#887960');
    for(let j=0;j<3;j++){
      const u=x-.66+j*.61,v=y+.16*(j%2);
      mesh.ellipsoid(u,v,.57,.29,.36,.42,j%2?'#77916a':'#637e60',7);
      mesh.ellipsoid(u+.16,v+.035,.73,.15,.19,.25,'#879b73',6);
    }
  }
  for(const x of [-4.16,4.13]){
    mesh.cylinder([x,6.78,.15],[x,6.72,2.3],.075,'#6c7470',5);
    b(x,6.73,2.23,.29,.27,.228,'#d5be94');
    b(x,6.73,2.46,.37,.34,.038,'#78817c');
  }
  buildDramaBangkokSkyline(mesh,57,true);
}

function buildDramaStaffLounge(mesh){
  const b=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  b(0,2,-.14,10.24,10.53,.14,'#b5b8a9');
  b(0,7.28,0,10.27,.20,3.42,'#bbc2b2');
  b(-5.06,2,0,.16,10.53,3.38,'#aeb8a9');
  b(5.06,2,0,.16,10.53,3.38,'#aeb8a9');
  b(-1.32,7.154,.90,6.5,.052,2.0,'#a4b9b7');
  for(const x of [-4.21,-2.49,-.77,.95,2.67])b(x,7.107,.88,.059,.046,2.04,'#879a91');
  for(let i=0;i<7;i++){
    const x=-4.02+i*.81,h=.31+(i%4)*.33;
    b(x,7.093,.97,.50,.02,h,'#7f9b9f');
    for(let j=0;j<h/.24;j++)b(x,7.078,1.06+j*.24,.32,.008,.043,'#a9bcaf');
  }
  b(-1.48,3.66,.98,1.25,.16,1.10,'#8b927b');
  for(const x of [-2.05,-.91])b(x,3.66,.07,.078,.14,2.05,'#787c69');
  b(3.62,4.54,0,1.43,.84,.94,'#a0987e');
  b(3.62,4.54,.94,1.51,.91,.066,'#b8b5a2');
  b(3.82,4.53,1.013,.61,.48,.455,'#a4a79a');
  b(3.82,4.276,1.259,.38,.015,.103,'#788e83');
  for(const x of [3.12,3.29,3.45])
    mesh.cylinder([x,4.24,1.01],[x,4.24,1.175],.064,'#c4bba4',8,.082);
  for(const y of [-1.6,1.15,4.27,6.64])b(0,y,3.296,8.51,.12,.071,'#d4d6c4');
}

function buildDramaMorningBank(mesh){
  buildDramaRiverBank(mesh,{morning:true});
}
function buildDramaTempleEmpty(mesh){
  buildDramaFuneralSet(mesh,{after:true});
  mesh.box(-1.85,8.60,.02,2.05,.82,.92,'#785249');
  mesh.box(-1.85,8.60,.95,2.12,.87,.107,'#e9d9bf');
}
