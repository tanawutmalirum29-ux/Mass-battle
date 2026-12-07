'use strict';

// Metres, +Y into the pavilion, +Z up. Keep the middle approach and the
// 0..7 m confrontation area free of blocking scenery.
function buildDramaFuneralSet(mesh) {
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
