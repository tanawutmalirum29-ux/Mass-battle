'use strict';

// Head-local axes are forward, left and up. The same cut of a hood, crown or
// helmet survives a change of camera distance. Only the small features drop out.
const STORY_HEAD_SHAPES = {
  king:           {width:.189,jaw:.99,nose:.072,iris:'#725640'},
  queen:          {width:.170,jaw:.81,nose:.055,iris:'#406a61'},
  commander:      {width:.186,jaw:1.07,nose:.067,iris:'#554c42'},
  enemyCommander: {width:.195,jaw:1.01,nose:.079,iris:'#665143'},
  scout:          {width:.168,jaw:.81,nose:.051,iris:'#777342'},
  engineer:       {width:.194,jaw:.97,nose:.061,iris:'#6c543a'},
  healer:         {width:.180,jaw:.86,nose:.052,iris:'#536856'},
  mother:         {width:.183,jaw:.83,nose:.061,iris:'#704d39'},
  child:          {width:.193,jaw:.86,nose:.035,iris:'#8b5d37'},
  soldier:        {width:.180,jaw:.94,nose:.061,iris:'#635746'},
  civilian:       {width:.177,jaw:.87,nose:.055,iris:'#6c5541'}
};

const STORY_VILLAGE_FACES = [
  {width:.166,jaw:.82,nose:.049,iris:'#684e37'}, {width:.184,jaw:1.01,nose:.063,iris:'#534c40'},
  {width:.193,jaw:.89,nose:.042,iris:'#795740'}, {width:.173,jaw:.94,nose:.074,iris:'#655946'}
];

function drawStoryHead(mesh,actor,pose,role,palette,level,worldPoint,time) {
  const child=role==='child',far=level===0,fine=level===2;
  const resident=actor.villager,young=resident?.age==='youth';
  const baseShape=STORY_VILLAGE_FACES[resident?.face]||STORY_HEAD_SHAPES[role]||STORY_HEAD_SHAPES.civilian;
  // Only opt-in character models change the rig geometry. The old medieval
  // cast and extras keep their exact default profile and animation.
  const model=actor.facialGeometry;
  const shape=model?{...baseShape,...model}:baseShape;
  const {skin,hair}=palette,{width,jaw,nose,iris}=shape;
  const expression=pose.expression;
  const scale=Number.isFinite(actor.scale)?actor.scale:(child?.62:1);
  const size=scale*(child?1.17:young?1.08:1);
  const origin=worldPoint([pose.lean+.015,pose.hip[1]*.72,pose.shoulderZ+.30]);
  const turn=(Number.isFinite(actor.heading)?actor.heading:0)+pose.headYaw;
  const cy=Math.cos(turn),sy=Math.sin(turn),cp=Math.cos(pose.headPitch),sp=Math.sin(pose.headPitch);
  const cr=Math.cos(expression.roll),sr=Math.sin(expression.roll);
  function rotate([x,y,z]) {
    const across=y*cr-z*sr,up=y*sr+z*cr,along=x*cp+up*sp;
    return [along*cy-across*sy,along*sy+across*cy,up*cp-x*sp];
  }
  function point(p){
    const shaped=model?[p[0],p[1],p[2]*(model.height??1)]:p;
    const n=rotate(shaped);return origin.map((v,i)=>v+n[i]*size);
  }
  function face(vertices,colour) {
    const p=vertices.map(point);
    if(p.length===4)mesh.quad(p[0],p[1],p[2],p[3],colour);
    else for(let i=1;i<p.length-1;i++)mesh.tri(p[0],p[i],p[i+1],colour);
  }
  const count=far?6:fine?16:10;
  const {ring,oval:facetedOval}=storyHeadPrimitives(face,count,far);
  function oval(centre,radii,colour,n){
    if(!fine||!mesh.surfaceQuad||(colour!==skin&&colour!==hair))return facetedOval(centre,radii,colour,n);
    const [x,y,z]=centre,[rx,ry,rz]=radii;
    const rows=[[-1,.27],[-.43,.86],[.22,1],[.72,.76],[1,.31]].map(([h,r])=>
      ring(a=>[x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r,z+rz*h],Math.max(8,n||8)));
    softSurface(rows,true,colour);face(rows.at(-1),colour);
  }

  // Each section sets chin, jaw, cheekbone, brow or cranium separately. The
  // mouth and lids sample this same surface, including the opening jaw.
  const chinDrop=expression.jaw*.023;
  const profile=[
    [-.207-chinDrop,.36*jaw,.080,.062,.056],[-.167-chinDrop*.88,.66*jaw,.118,.110,.043],
    [-.098-chinDrop*.48,.90*jaw,.148,.152,.022],[-.045,.98,.159,.177,.012],
    [.003,1.01,.171,.186,.004],[.042,1,.156,.188,0],
    [.087,.99,.180,.188,-.004],[.154,.93,.170,.179,-.014],
    [.205,.73,.134,.143,-.022],[.233,.38,.073,.09,-.023]
  ];
  if(model){
    const chin=model.chin??1, cheek=model.cheek??1, zygoma=model.zygoma??0;
    profile[0][1]*=chin;profile[1][1]*=(chin+1)*.5;
    profile[0][4]+=model.chinForward??0;profile[1][4]+=(model.chinForward??0)*.58;
    profile[3][1]*=cheek;profile[4][1]*=cheek;profile[5][1]*=(cheek+1)*.5;
    profile[3][2]+=zygoma*.56;profile[4][2]+=zygoma;profile[5][2]+=zygoma*.64;
  }
  if(child||young)for(const row of profile)if(row[0]<.035)row[0]=.035+(row[0]-.035)*.86;
  const sections=far?[profile[0],profile[2],profile[4],profile[6],profile[9]]:profile;
  const surface=sections.map(([z,w,front,back,x])=>ring(a=>{
    const c=Math.cos(a);return [x+c*(c>=0?front:back),width*w*Math.sin(a),z];
  }));
  function softSurface(rows,closed,colour=skin){
    if(!fine||!mesh.surfaceQuad){
      for(let k=1;k<rows.length;k++)for(let i=0;i<(closed?rows[k].length:rows[k].length-1);i++){
        const j=(i+1)%rows[k].length;face([rows[k-1][i],rows[k-1][j],rows[k][j],rows[k][i]],colour);
      }
      return;
    }
    const vertices=rows.map(row=>row.map(point));
    const normals=rows.map((row,k)=>row.map((p,i)=>{
      const n=row.length,prev=closed?(i+n-1)%n:Math.max(0,i-1),next=closed?(i+1)%n:Math.min(n-1,i+1);
      const tangent=row[next].map((v,axis)=>v-row[prev][axis]);
      const below=rows[Math.max(0,k-1)][i],above=rows[Math.min(rows.length-1,k+1)][i];
      const normal=storyActorUnit(storyActorCross(tangent,above.map((v,axis)=>v-below[axis])));
      return rotate(model?storyActorUnit([normal[0],normal[1],normal[2]/(model.height??1)]):normal);
    }));
    for(let k=1;k<vertices.length;k++)for(let i=0;i<(closed?vertices[k].length:vertices[k].length-1);i++){
      const j=(i+1)%vertices[k].length;
      mesh.surfaceQuad([vertices[k-1][i],vertices[k-1][j],vertices[k][j],vertices[k][i]],
        [normals[k-1][i],normals[k-1][j],normals[k][j],normals[k][i]],colour);
    }
  }
  softSurface(surface,true);
  face(surface.at(-1),skin);
  face([...surface[0]].reverse(),skin);

  function skinX(y,z){
    let k=1;
    while(k<profile.length-1&&profile[k][0]<z)k++;
    const lo=profile[k-1],hi=profile[k],u=storyActorClamp((z-lo[0])/(hi[0]-lo[0]),0,1);
    const section=row=>row[4]+row[2]*Math.sqrt(Math.max(0,1-(y/(row[1]*width))**2));
    return section(lo)+(section(hi)-section(lo))*u;
  }
  const onFace=(y,z,out=.005)=>[skinX(y,z)+out,y,z];
  const noseTip=(child?-.012:-.026)+(model?.tipRise??0);
  const noseWidth=model?.noseWidth??1,bridge=model?.bridge??1;
  if(far){
    const tip=[.170+nose,0,noseTip];
    const bridge=onFace(0,.066),left=onFace(-.034*noseWidth,-.040),right=onFace(.034*noseWidth,-.040);
    face([bridge,left,tip],skin);face([bridge,tip,right],skin);
  }else{
    const ridge=[[-.049,.023,.04],[-.039,.038,.39],[noseTip,.034,1],[.003,.025,.75],
      [.041,.022,.36],[.072,.021,.05]];
    softSurface(ridge.map(([z,half,depth])=>[-1,-.55,0,.55,1].map(u=>
      onFace(u*half*noseWidth,z,.002+nose*depth*(z>.001?bridge:1)*(1-u*u)))),false);
    if(fine)for(const side of [-1,1])face([onFace(side*.013,-.042,.019),
      onFace(side*.026,-.039,.016),onFace(side*.021,-.044,.012)],'#b77860');
  }

  if(!far){
    for(const side of [-1,1]){
      oval([-.021,side*width,-.016],[.041,.030,.060],skin,6);
      if(fine)oval([-.014,side*(width+.023),-.018],[.019,.011,.032],'#ae765f',5);
      const centre=width*.42*(model?.eyeSpacing??1),half=(child?.057:.050)*(model?.eyeWidth??1),open=expression.eyeOpen;
      function eye(u,v,depth=.010){
        const y=side*(centre+u*half),arch=Math.max(0,1-u*u);
        const z=.035+u*(model?.eyeSlant??.004)+v*(v<0?.015:.020)*arch*open*(model?.eyeHeight??1);
        return onFace(y,z,depth+.007*arch);
      }
      const samples=[-1,-.54,0,.54,1];
      for(let i=1;i<samples.length;i++){
        const a=samples[i-1],b=samples[i];
        face([eye(a,-1),eye(b,-1),eye(b,1),eye(a,1)],'#eee1cb');
      }
      const gaze=pose.eyeAim*side*.64;
      if(open>.06){
        face(ring(a=>eye(gaze+.42*Math.cos(a),.84*Math.sin(a),.023),8),iris);
        face(ring(a=>eye(gaze+.23*Math.cos(a),.61*Math.sin(a),.026),6),'#352e2d');
        if(fine)face(ring(a=>eye(gaze-.10+.073*Math.cos(a),.34+.16*Math.sin(a),.028),5),'#fff0cf');
      }
      for(let i=1;i<samples.length;i++){
        const a=eye(samples[i-1],1,.021),b=eye(samples[i],1,.021);
        face([a,b,[b[0],b[1],b[2]+.004],[a[0],a[1],a[2]+.004]],hair);
      }
      const brow=(u,edge)=>{
        const y=side*(centre+u*half),mix=(u+1)/2;
        const z=.077+(model?.browRise??0)+(model?.browArch??.012)*(1-u*u)+expression.innerBrow*(1-mix)+expression.outerBrow*mix+edge*(.006-.003*u);
        return onFace(y,z,.012);
      };
      for(const [a,b] of [[-1,-.18],[-.18,.48],[.48,1]])
        face([brow(a,-1),brow(b,-1),brow(b,1),brow(a,1)],hair);
    }
    const half=(child?.050:.057)*(model?.mouthWidth??1)-expression.round*.017;
    const opening=.0015+expression.jaw*.034;
    function lip(u,level) {
      const bow=1-u*u,z=(child?-.079:-.089)+(.003+expression.smile)*u*u;
      const heights=[-.012-opening*bow,-opening*bow,.28*opening*bow,.28*opening*bow+.009];
      return onFace(u*half,z+heights[level]*bow,.008+bow*(level===0?.009:.014));
    }
    for(let i=0;i<4;i++){
      const a=i*.5-1,b=a+.5;
      for(const [row,colour] of [[0,'#cb907a'],[1,'#674239'],[2,'#ae7366']])
        face([lip(a,row),lip(b,row),lip(b,row+1),lip(a,row+1)],colour);
    }
  }

  const fullBeard=role==='king'||role==='enemyCommander'||role==='engineer'||resident?.beard||palette.facial===2;
  if(fullBeard||palette.facial===1){
    // The beard follows the cheeks and under-chin, leaving the lips exposed.
    const upper=[],lower=[],ridge=[];
    for(let i=0;i<=8;i++){
      const u=(i-4)/4,a=u*1.38,z=-.127+.119*Math.abs(u)**2;
      upper.push([.022+.163*Math.cos(a),width*.94*Math.sin(a),z]);
      ridge.push([.030+.144*Math.cos(a),width*.85*Math.sin(a),z-.048]);
      lower.push([.010+.098*Math.cos(a),width*.66*Math.sin(a),-.221-chinDrop+.115*Math.abs(u)]);
    }
    if(fullBeard)for(let i=0;i<8;i++){
      face([upper[i],upper[i+1],ridge[i+1],ridge[i]],hair);
      face([ridge[i],ridge[i+1],lower[i+1],lower[i]],role==='king'&&i%3===0?'#795b42':hair);
    }
    if(!far)for(const side of [-1,1])face([onFace(side*.004,-.055,.018),onFace(side*.045,-.059,.019),
      onFace(side*.080,-.098,.020),onFace(side*.035,-.078,.019),onFace(side*.004,-.071,.018)],hair);
  }

  const costume=storyHeadCostume(role,palette,level,width,resident?.hat);
  const mounted=costume.points.map(point);
  for(const polygon of costume.faces){
    const [a,b,c,d]=polygon.indices;
    if(d===undefined)mesh.tri(mounted[a],mounted[b],mounted[c],polygon.colour);
    else if(fine&&polygon.normals&&mesh.surfaceQuad)mesh.surfaceQuad([mounted[a],mounted[b],mounted[c],mounted[d]],
      polygon.normals.map(normal=>rotate(model?storyActorUnit([normal[0],normal[1],normal[2]/(model.height??1)]):normal)),polygon.colour);
    else mesh.quad(mounted[a],mounted[b],mounted[c],mounted[d],polygon.colour);
  }
  if(role==='mother'||child||resident?.hat==='braid'){
    const tie=child?'#cb6545':resident?palette.trim:palette.cloth;
    const side=child?-1:1;
    const lag=storyActorFabric(pose,time,side,1);
    // A continuous plait tapers from the nape. Alternating raised folds read
    // as intertwined hair instead of the previous stack of detached balls.
    const length=child?.15:.245,start=child?.083:.064;
    const braid=Array.from({length:far?5:9},(_,row)=>{
      const u=row/(far?4:8),radius=(.065-.031*u)*(1-.23*Math.sin(u*Math.PI*4)**2);
      const center=[-.149-.034*u+lag[0]*u*u*.32,side*(.108+.039*u)+lag[1]*u*u*.30,start-length*u];
      return ring(a=>[center[0]+Math.cos(a)*radius,center[1]+Math.sin(a)*radius*.91,center[2]],far?6:10);
    }).reverse();
    softSurface(braid,true,hair);face(braid[0],hair);face(braid.at(-1),hair);
    const tip=braid[1].reduce((sum,p)=>sum.map((v,i)=>v+p[i]/braid[1].length),[0,0,0]);
    oval(tip,[.040,.041,.017],tie,6);
  }
}

function storyHeadPrimitives(face,count,far){
  const ring=(fn,n=count)=>Array.from({length:n},(_,i)=>fn(i*2*Math.PI/n,i));
  const ellipse=(x,y,z,rx,ry,n)=>ring(a=>[x+rx*Math.cos(a),y+ry*Math.sin(a),z],n);
  function join(a,b,colour) {
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      face([a[i],a[j],b[j],b[i]],colour);
    }
  }
  function shell(rings,colour) {
    for(let i=1;i<rings.length;i++)join(rings[i-1],rings[i],colour);
    face(rings[rings.length-1],colour);
  }
  function oval([x,y,z],[rx,ry,rz],colour,n=far?5:8) {
    shell([[-1,.27],[-.43,.86],[.22,1],[.72,.76],[1,.31]].map(([h,r])=>
      ellipse(x,y,z+rz*h,rx*r,ry*r,n)),colour);
  }
  return {ring,ellipse,join,shell,oval};
}

// These surfaces stay rigid in head space. Index shared ring vertices once so
// every visible hood, crown or helmet only transforms each vertex once a frame.
const storyHeadCostumes=new Map();
function storyHeadCostume(role,palette,level,width,hat){
  const far=level===0,child=role==='child',royal=role==='king'||role==='queen';
  const officer=role==='commander'||role==='enemyCommander',helmet=officer||role==='soldier'||role==='guard';
  const {hair,trim}=palette;
  const key=[role,level,width,hat,hair,trim,palette.dark,role==='mother'?palette.cloth:'',palette.helm??'',palette.helm?palette.cloth:''].join('|');
  if(storyHeadCostumes.has(key))return storyHeadCostumes.get(key);
  const points=[],faces=[],index=new Map();
  function face(vertices,colour){
    const ids=vertices.map(p=>{
      if(!index.has(p)){index.set(p,points.length);points.push(p);}
      return index.get(p);
    });
    if(ids.length===4)faces.push({indices:ids,colour});
    else for(let i=1;i<ids.length-1;i++)faces.push({indices:[ids[0],ids[i],ids[i+1]],colour});
  }
  const count=far?6:level===2?16:10;
  const {ring,ellipse,join,shell,oval}=storyHeadPrimitives(face,count,far);
  // A changing hairline exposes the forehead, wraps the temples and reaches
  // the nape. Even a bare head has a front and a back in a wide shot.
  const hairline=ring(a=>{
    const front=(Math.cos(a)+1)/2;
    const z=-.112+.249*front*front+.014*Math.sin(2*a+.4);
    return [-.015+.191*Math.cos(a),Math.sin(a)*(width+.009),z];
  });
  // Under a helmet only the hair below the rim shows; the upper hair shell
  // would poke through the iron as dark flecks.
  if(helmet)join(hairline,ellipse(-.024,0,.150,.178,width+.006),hair);
  else shell([hairline,ellipse(-.024,0,.155,.184,width+.011),ellipse(-.030,0,.221,.147,width*.82),
    ellipse(-.036,0,.258,.070,width*.45)],hair);

  if(hat){
    const band=(z,rx,ry)=>ellipse(-.02,0,z,rx,ry);
    if(hat==='straw'){
      const brim=ring(a=>[-.018+.342*Math.cos(a),.319*Math.sin(a),.105-.025*Math.cos(2*a)]);
      const rim=brim.map(([x,y,z])=>[x,y,z+.016]);
      join(brim,rim,'#a4814d');
      const base=band(.161,.209,width+.032);
      join(rim,base,'#dcb973');
      shell([base,band(.199,.202,width+.026)],palette.dark);
      shell([band(.199,.202,width+.026),band(.289,.125,.12),band(.316,.068,.063)],'#e1bf7e');
    }else if(hat==='baker'){
      const base=band(.111,.20,width+.024),top=band(.171,.204,width+.028);
      join(base,top,'#c7b995');
      const pleats=ring((a,i)=>{const r=i%2?.216:.239;return [-.044+r*Math.cos(a),r*Math.sin(a),.247+.016*Math.cos(a)];});
      shell([top,pleats,ellipse(-.066,.022,.311,.155,.158),ellipse(-.077,.025,.330,.061,.066)],'#f1e5c8');
    }else if(hat==='headwrap'||hat==='kerchief'){
      const tied=hat==='kerchief',colour=tied?trim:palette.dark;
      const base=ring(a=>[-.018+.204*Math.cos(a),(width+.023)*Math.sin(a),.073+.044*Math.cos(a)+.018*Math.sin(a)]);
      const fold=base.map(([x,y,z])=>[x*1.018,y*1.028,z+.048]);
      join(base,fold,colour);
      shell([fold,band(.191,.213,width+.034),band(.253,.158,.153),band(.278,.085,.080)],tied?colour:trim);
      face([[-.188,-.07,.121],[-.205,.076,.112],[-.241,.069,tied?-.198:-.095]],colour);
      face([[-.188,-.07,.121],[-.241,.069,tied?-.198:-.095],[-.236,-.101,-.065]],colour);
    }else if(hat==='knit'||hat==='sidecap'){
      const cap=hat==='sidecap',base=band(.093,.202,width+.018),roll=band(.154,.213,width+.031);
      join(base,roll,cap?trim:palette.dark);
      shell([roll,ellipse(-.046,cap?.042:0,.232,.193,.188),
        ellipse(cap?-.092:-.037,cap?.061:0,.290,.108,.099)],palette.dark);
      if(cap)face([[.132,-.137,.128],[.241,-.084,.104],[.247,.085,.105],[.130,.143,.138]],trim);
    }else if(hat==='bun'){
      oval([-.177,0,.116],[.109,.114,.106],hair,far?6:8);
      join(band(.125,.197,width+.015),band(.149,.198,width+.016),trim);
    }
  }else if(royal){
    if(role==='queen')oval([-.185,0,.074],[.091,.120,.116],hair,far?6:10);
    const queen=role==='queen',n=far?8:12;
    const band=(z,rx,ry)=>ellipse(-.007,0,z,rx,ry,n);
    const lo=band(queen?.137:.153,.188,width+.008);
    const bevel=band(queen?.157:.175,.199,width+.020),hi=band(queen?.184:.228,.194,width+.015);
    join(lo,bevel,'#a7753e');join(bevel,hi,trim);
    const inner=band(queen?.184:.228,.180,width+.002);
    join(hi,inner,'#fff0af');
    for(let i=0;i<n;i++){
      const j=(i+1)%n,a=(i+.5)*2*Math.PI/n;
      const rise=queen?.044+.077*Math.max(0,Math.cos(a))**4:.072+(i%2)*.050;
      const peak=[-.007+.187*Math.cos(a),(width+.012)*Math.sin(a),hi[i][2]+rise];
      const mid=storyActorMix(hi[i],hi[j],.5);mid[0]+=.012*Math.cos(a);mid[1]+=.012*Math.sin(a);
      face([hi[i],mid,peak],trim);face([mid,hi[j],peak],'#f7d789');
    }
    oval([.195,0,queen?.193:.207],[.020,.037,.042],queen?'#459b93':'#a94e42',6);
    if(!far&&queen)for(const side of [-1,1])oval([-.012,side*(width+.027),-.096],[.014,.014,.033],trim,6);
  }else if(helmet){
    const style=officer?0:(palette.helm||0);
    const iron=role==='enemyCommander'?'#707579':'#788b97',edge=officer||style===3?trim:'#a4a399';
    const low=ring(a=>[-.017+.200*Math.cos(a),(width+.024)*Math.sin(a),.024+.060*Math.cos(a)]);
    const brim=ring(a=>[-.014+.211*Math.cos(a),(width+.035)*Math.sin(a),.055+.059*Math.cos(a)]);
    join(low,brim,edge);
    shell([brim,ellipse(-.022,0,.177,.200,width+.030),ellipse(-.036,0,.245,.150,width*.86),
      ellipse(-.049,0,.282,.062,.072)],iron);
    for(const side of [-1,1]){
      const cheek=(x,y,z)=>[x,side*y,z];
      face([cheek(.11,width+.015,.093),cheek(-.125,width+.01,.071),cheek(-.119,width+.024,-.093),
        cheek(.026,width+.036,-.138),cheek(.068,width+.027,-.058)],iron);
    }
    if(style===1||style===3){
      // 1: comb crest in squad colour front to back; 3: short tuft at the crown.
      const n=far?4:6,rows=style===1
        ?[[.150,.255,.010,.014],[.090,.300,.014,.030],[-.030,.318,.016,.038],[-.150,.295,.014,.032],[-.240,.215,.010,.018]]
        :[[-.010,.285,.020,.020],[-.065,.335,.034,.060],[-.140,.318,.030,.058],[-.215,.245,.014,.026]];
      shell(rows.map(([x,z,ry,rz])=>ring(a=>[x,Math.cos(a)*ry,z+Math.sin(a)*rz],n)),palette.cloth);
    }
    if(style===2&&!far){
      // Nasal bar: a narrow iron strip from the brow down past the bridge of the nose.
      face([[.192,-.011,.172],[.192,.011,.172],[.252,.013,-.010],[.252,-.013,-.010]],'#8d9aa3');
    }
    if(officer){
      const n=far?4:8,plume=role==='enemyCommander'?'#a65343':'#416c91';
      const rows=[[.135,.27,.032,.024],[.086,.345,.058,.078],[-.035,.363,.064,.091],[-.17,.327,.042,.077],[-.265,.218,.012,.027]];
      const sections=rows.map(([x,z,ry,rz])=>ring(a=>[x,Math.cos(a)*ry,z+Math.sin(a)*rz],n));
      shell(sections,plume);
    }
  }else if(role==='scout'||role==='archer'||role==='healer'){
    const hood=role==='healer'?'#ede3c9':palette.dark;
    const rim=role==='healer'?palette.trim:'#87916e';
    const edge=ring(a=>{
      const f=(1+Math.cos(a))*.5;
      return [-.027+.225*Math.cos(a),(.201+.015*(1-f))*Math.sin(a),-.233+.382*f*f];
    });
    const lip=edge.map(([x,y,z])=>[x+.009,y*.991,z-.018]);
    join(lip,edge,rim);
    shell([edge,ellipse(-.023,0,.169,.229,.219),ellipse(-.045,0,.246,.174,.177),
      ellipse(-.060,0,.285,.084,.096)],hood);
    if(role==='healer')oval([-.183,0,.042],[.066,.109,.079],hood,6);
  }else if(role==='engineer'){
    shell([ellipse(-.019,0,.123,.192,.204),ellipse(-.029,0,.157,.207,.212),
      ellipse(-.052,0,.228,.171,.180),ellipse(-.061,0,.251,.091,.112)],palette.dark);
    if(!far)for(const side of [-1,1]){
      oval([.155,side*.079,.154],[.041,.069,.054],'#b88d50',8);
      oval([.185,side*.083,.155],[.023,.050,.039],'#5a807d',8);
    }
  }else if(role==='mother'||child){
    const tie=child?'#cb6545':palette.cloth;
    if(!child){
      const wrap=ring(a=>[-.019+.199*Math.cos(a),(width+.018)*Math.sin(a),.078+.047*Math.cos(a)]);
      join(wrap,wrap.map(([x,y,z])=>[x-.006,y,z+.053]),tie);
    }
    if(!far&&child){
      face([[.091,-.14,.186],[.174,-.078,.180],[.174,.049,.146],[.135,.116,.150],[.143,.092,.101]],hair);
    }
  }
  // Keep the visible haircut rounded without smoothing a crown, helmet edge
  // or fabric seam into it. Shared scalp vertices are cached with the mesh.
  if(level===2){
    const accumulated=new Map();
    for(const polygon of faces){
      if(polygon.colour!==hair)continue;
      const [a,b,c]=polygon.indices.map(i=>points[i]);
      const normal=storyActorCross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i]));
      for(const i of polygon.indices){
        const sum=accumulated.get(i)||[0,0,0];
        accumulated.set(i,sum.map((v,j)=>v+normal[j]));
      }
    }
    for(const polygon of faces)if(polygon.colour===hair&&polygon.indices.length===4)
      polygon.normals=polygon.indices.map(i=>storyActorUnit(accumulated.get(i)));
  }
  const model={points,faces};
  if(storyHeadCostumes.size>=128)storyHeadCostumes.delete(storyHeadCostumes.keys().next().value);
  storyHeadCostumes.set(key,model);
  return model;
}
