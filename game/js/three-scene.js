'use strict';

let battle3D = null;

// WebGL2 scene renderer. All combat remains in Battle; this is presentation only.
// The only recording surface is the pre-existing 2D #game canvas.
function createBattle3D() {
  const screen = document.createElement('canvas');
  const gl = screen.getContext('webgl2', {
    alpha: false, antialias: true, depth: true, stencil: false,
    preserveDrawingBuffer: true, powerPreference: 'high-performance'
  });
  if (!gl) throw Error('WebGL2 is not available on this device');
  let lost = false;
  screen.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    if (typeof notify === 'function') notify('กราฟิก 3D ถูกหยุดโดยอุปกรณ์ · เปลี่ยนเป็นมุม 2D');
  });

  function shader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw Error('3D shader: ' + error);
    }
    return shader;
  }
  function program(vs, fs) {
    const p = gl.createProgram(), vertex = shader(gl.VERTEX_SHADER, vs), fragment = shader(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, vertex);
    gl.attachShader(p, fragment);
    gl.linkProgram(p);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw Error('3D program: ' + error);
    }
    return p;
  }

  const common = [
    '#version 300 es',
    'precision highp float;',
    'layout(location=0) in vec3 aPos;',
    'layout(location=1) in vec3 aNormal;',
    'layout(location=2) in float aMaterial;',
    'layout(location=3) in vec4 iPose;',
    'layout(location=4) in vec4 iState;',
    'uniform mat4 uVP;',
    'uniform float uClock;',
    'out vec3 vNormal;',
    'out float vMaterial, vTeam, vFlash, vFog;',
    'void main(){',
    ' float c=cos(iPose.z),s=sin(iPose.z);',
    ' vec3 p=aPos;',
    ' p.z+=sin(uClock*9.0+iPose.x*.37+iPose.y*.21)*iState.z*.38;',
    ' p.x+=iState.w*p.z*.03;',
    ' vec3 world=vec3(iPose.xy+vec2(c*p.x-s*p.y,s*p.x+c*p.y),p.z);',
    ' vNormal=normalize(vec3(c*aNormal.x-s*aNormal.y,s*aNormal.x+c*aNormal.y,aNormal.z));',
    ' vMaterial=aMaterial; vTeam=iState.x;vFlash=iState.y;',
    ' gl_Position=uVP*vec4(world,1.0);vFog=gl_Position.w;',
    '}'
  ].join('\n');
  const colorFragment = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 vNormal;',
    'in float vMaterial,vTeam,vFlash,vFog;',
    'uniform vec3 uSky;',
    'out vec4 outColor;',
    'void main(){',
    ' vec3 faction=mix(vec3(.24,.57,.91),vec3(.86,.28,.25),step(.5,vTeam));',
    ' vec3 c=faction;',
    ' if(vMaterial>7.5)c=faction*.47;',
    ' else if(vMaterial>6.5)c=vec3(1.0,.65,.21);',
    ' else if(vMaterial>5.5)c=vec3(.21,.26,.28);',
    ' else if(vMaterial>4.5)c=vec3(.75,.81,.81);',
    ' else if(vMaterial>3.5)c=vec3(.80,.65,.38);',
    ' else if(vMaterial>2.5)c=vec3(.29,.21,.16);',
    ' else if(vMaterial>1.5)c=vec3(.73,.58,.43);',
    ' else if(vMaterial>.5)c=vec3(.51,.61,.65);',
    ' float sun=max(0.,dot(normalize(vNormal),normalize(vec3(-.37,.43,.81))));',
    ' c*=.32+sun*.86;',
    ' c+=vec3(.12,.14,.17)*max(0.,dot(vNormal,vec3(.0,.0,1.)));',
    ' c=mix(c,vec3(1.,.94,.72),clamp(vFlash,0.,1.)*.75);',
    ' c=mix(c,uSky,smoothstep(1800.,7900.,vFog)*.65);',
    ' outColor=vec4(pow(c,vec3(.92)),1.);',
    '}'
  ].join('\n');
  const mainProgram = program(common, colorFragment);
  const mainVP = gl.getUniformLocation(mainProgram, 'uVP');
  const mainClock = gl.getUniformLocation(mainProgram, 'uClock');
  const mainSky = gl.getUniformLocation(mainProgram, 'uSky');

  const skyProgram = program([
    '#version 300 es','precision highp float;',
    'const vec2 xy[3]=vec2[](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));',
    'out vec2 vUV;',
    'void main(){vUV=xy[gl_VertexID]*.5+.5;gl_Position=vec4(xy[gl_VertexID],0.,1.);}'
  ].join('\n'), [
    '#version 300 es','precision highp float;','in vec2 vUV;',
    'out vec4 fragColor;uniform vec3 uHorizon;',
    'void main(){float h=clamp(vUV.y,0.,1.);',
    ' vec3 sky=mix(uHorizon*.60,uHorizon*1.23,smoothstep(.0,1.,h));',
    ' sky+=vec3(.12,.10,.075)*pow(1.-abs(h-.53),10.);',
    ' fragColor=vec4(sky,1.);}'
  ].join('\n'));
  const skyLoc = gl.getUniformLocation(skyProgram, 'uHorizon');
  const floorProgram = program([
    '#version 300 es','precision highp float;',
    'layout(location=0) in vec3 aPos;uniform mat4 uVP;',
    'out vec2 vLand;out float vDepth;',
    'void main(){vLand=aPos.xy;gl_Position=uVP*vec4(aPos,1.);vDepth=gl_Position.w;}'
  ].join('\n'),[
    '#version 300 es','precision highp float;','in vec2 vLand;in float vDepth;',
    'out vec4 fragColor;uniform int uTheme;uniform vec3 uSky;',
    'float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}',
    'void main(){',
    ' vec3 grass=vec3(.255,.345,.236), sand=vec3(.47,.405,.292),snow=vec3(.62,.69,.69);',
    ' vec3 c=uTheme==1?sand:uTheme==2?snow:grass;',
    ' vec2 p=vLand*.006;',
    ' float grains=hash(floor(vLand*.31))*.10;',
    ' float fleck=sin(p.x*7.+sin(p.y*4.))*sin(p.y*5.+p.x*.24);',
    ' float large=sin(p.x*.76)*cos(p.y*.87);',
    ' c*=(.91+grains+fleck*.028+large*.047);',
    ' float central=1.-smoothstep(0.,1000.,abs(vLand.y-1300.));',
    ' c=mix(c,c*.87,central*.10);',
    ' float grid=max(1.-smoothstep(.0,1.7,abs(mod(vLand.x,200.)-100.)),1.-smoothstep(.0,1.7,abs(mod(vLand.y,200.)-100.)));',
    ' c=mix(c,c*1.07,grid*.10);',
    ' c=mix(c,uSky,smoothstep(2200.,8000.,vDepth)*.62);',
    ' fragColor=vec4(c,1.);}',
  ].join('\n'));
  const floorVP = gl.getUniformLocation(floorProgram,'uVP');
  const floorTheme = gl.getUniformLocation(floorProgram,'uTheme');
  const floorSky = gl.getUniformLocation(floorProgram,'uSky');
  const floorVAO = gl.createVertexArray(), floorBuffer=gl.createBuffer();
  gl.bindVertexArray(floorVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER,floorBuffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([
    0,0,0, 4000,0,0, 0,2600,0, 0,2600,0, 4000,0,0, 4000,2600,0
  ]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);

  // Geometry uses local +X as the direction a unit faces and +Z as height.
  // Each soldier is a real lit 3D mesh: legs, torso, head and type-specific gear.
  function geometry(kind,compact) {
    const v=[];
    function tri(a,b,c,n,m) {
      for (const p of [a,b,c]) v.push(p[0],p[1],p[2],n[0],n[1],n[2],m);
    }
    function cube(x,y,z,w,d,h,material) {
      const faces=[
        [[1,0,0], [[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]]],
        [[-1,0,0],[[-1,1,-1],[-1,-1,-1],[-1,-1,1],[-1,1,1]]],
        [[0,1,0],[[1,1,-1],[-1,1,-1],[-1,1,1],[1,1,1]]],
        [[0,-1,0],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]]],
        [[0,0,1],[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]],
        [[0,0,-1],[[-1,1,-1],[1,1,-1],[1,-1,-1],[-1,-1,-1]]]
      ];
      for(const [n,q] of faces) {
        const pp=q.map(p=>[x+p[0]*w*.5,y+p[1]*d*.5,z+p[2]*h*.5]);
        tri(pp[0],pp[1],pp[2],n,material);tri(pp[0],pp[2],pp[3],n,material);
      }
    }
    function rod(a,b,r,material,sides=6) {
      const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];
      const length=Math.hypot(...d)||1,dir=d.map(n=>n/length);
      let cross=[-dir[1],dir[0],0],m=Math.hypot(...cross);
      if(m<.01) {cross=[1,0,0];m=1;}
      cross=cross.map(n=>n/m);
      const other=[dir[1]*cross[2]-dir[2]*cross[1],dir[2]*cross[0]-dir[0]*cross[2],dir[0]*cross[1]-dir[1]*cross[0]];
      for(let i=0;i<sides;i++){
        let t=i*Math.PI*2/sides, u=(i+1)*Math.PI*2/sides;
        let normal=(angle)=>cross.map((e,j)=>e*Math.cos(angle)+other[j]*Math.sin(angle));
        const n0=normal(t),n1=normal(u),c0=a.map((x,j)=>x+n0[j]*r),c1=a.map((x,j)=>x+n1[j]*r),
          d0=b.map((x,j)=>x+n0[j]*r),d1=b.map((x,j)=>x+n1[j]*r);
        tri(c0,d0,d1,n0,material);tri(c0,d1,c1,n1,material);
      }
    }
    function head(x,y,z,rad,mat) {
      const top=[x,y,z+rad], bottom=[x,y,z-rad], ring=[];
      for(let i=0;i<8;i++){let a=i*Math.PI/4;ring.push([x+rad*Math.cos(a),y+rad*Math.sin(a),z]);}
      for(let i=0;i<8;i++){let a=ring[i],b=ring[(i+1)%8],n=[(a[0]+b[0]-2*x)/(rad*2),(a[1]+b[1]-2*y)/(rad*2),.6];tri(top,a,b,n,mat);tri(bottom,b,a,[n[0],n[1],-.6],mat);}
    }
    const r=TYPES[kind].r;
    cube(-r*.17,-r*.34,r*.62,r*.48,r*.52,r*1.04,kind===0?2:kind===4?3:6);
    cube(-r*.17,r*.34,r*.62,r*.48,r*.52,r*1.04,kind===0?2:kind===4?3:6);
    cube(0,0,r*1.71,r*1.28,r*1.13,r*1.40,0);
    cube(-r*.05,-r*.82,r*1.72,r*.44,r*.43,r*1.20,kind===0?2:1);
    cube(-r*.05,r*.82,r*1.72,r*.44,r*.43,r*1.20,kind===0?2:1);
    head(r*.06,0,r*2.85,r*.54,kind===0?2:kind===4?3:2);
    if(!compact) {
      cube(r*.03,0,r*3.25,r*.91,r*.89,r*.27,kind===1?1:kind===5?6:0);
      cube(r*.24,-r*.1,r*1.84,r*.55,r*.57,r*.31,kind===1?1:0);
      if(kind===1) {
        cube(r*.40,r*.83,r*1.67,r*.24,r*.94,r*1.36,8);
        cube(r*.54,r*.83,r*1.67,r*.10,r*.75,r*.78,1);
        rod([r*.31,-r*.96,r*1.6],[r*2,-r*.96,r*1.8],r*.105,4);
      } else if(kind===2) {
        rod([-r*.84,-r*.82,r*1.7],[r*3.4,-r*.82,r*2],r*.095,3);
        rod([r*3.26,-r*.82,r*2],[r*3.75,-r*.82,r*2.02],r*.22,4);
      } else if(kind===3) {
        rod([r*.30,-r*.75,r*.9],[r*.60,-r*.75,r*2.65],r*.09,3);
        rod([r*.60,-r*.75,r*2.65],[r*.88,-r*.75,r*1.75],r*.075,3);
        rod([r*.88,-r*.75,r*1.75],[r*.30,-r*.75,r*.9],r*.042,4);
        cube(r*.48,r*.77,r*1.6,r*.57,r*.42,r*1.04,3);
      } else if(kind===4) {
        cube(0,0,r*1.72,r*1.48,r*1.38,r*1.42,8);
        head(r*.11,0,r*3.03,r*.64,2);
        rod([r*.2,r*.95,r*1.6],[r*2.35,r*1.09,r*2],r*.22,3);
        cube(r*2.3,r*1.09,r*2,r*.92,r*.61,r*.72,4);
      } else if(kind===5) {
        rod([-r*.2,-r*.93,r*.5],[r*.88,-r*.93,r*3.45],r*.12,3);
        head(r*.88,-r*.93,r*3.45,r*.32,7);
        cube(-r*.06,0,r*2.52,r*1.29,r*1.26,r*.37,6);
      } else {
        cube(r*.36,-r*.79,r*1.7,r*.37,r*.45,r*.55,2);
      }
    } else if(kind===2 || kind===1) {
      rod([r*.36,-r*.72,r*1.65],[r*(kind===2?2.8:1.7),-r*.72,r*1.82],r*.105,4);
    } else if(kind===4) {
      cube(r*1.15,r*.9,r*1.72,r*1.1,r*.6,r*.85,3);
    } else if(kind===5) {
      rod([r*.14,-r*.87,r*.6],[r*.6,-r*.87,r*3.25],r*.10,3);
    }
    return new Float32Array(v);
  }
  const models=Array.from({length:6},(_,type)=>[geometry(type,true),geometry(type,false)]);
  const instanceBuffers=Array.from({length:6},()=>gl.createBuffer());
  const modelsVAO=models.map((pair,type)=>pair.map(mesh=>{
    const vao=gl.createVertexArray(),vbo=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    for(let i=0;i<3;i++)gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
    gl.vertexAttribPointer(1,3,gl.FLOAT,false,28,12);
    gl.vertexAttribPointer(2,1,gl.FLOAT,false,28,24);
    gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuffers[type]);
    gl.bufferData(gl.ARRAY_BUFFER,MAX*8*4,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,4,gl.FLOAT,false,32,0);gl.vertexAttribDivisor(3,1);
    gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,4,gl.FLOAT,false,32,16);gl.vertexAttribDivisor(4,1);
    return vao;
  }));
  const data=Array.from({length:6},()=>new Float32Array(MAX*8)),counts=new Int32Array(6);
  const shadowProgram=program([
    '#version 300 es','precision highp float;',
    'layout(location=0) in vec2 aPos;',
    'layout(location=3) in vec4 iPose;',
    'layout(location=4) in vec4 iState;',
    'uniform mat4 uVP;uniform float uSize;',
    'out vec2 vUV;',
    'void main(){vUV=aPos;vec2 p=iPose.xy+aPos*uSize;',
    'gl_Position=uVP*vec4(p,.13,1.);}'
  ].join('\n'),[
    '#version 300 es','precision highp float;',
    'in vec2 vUV;out vec4 outColor;',
    'void main(){float d=length(vUV);float a=(1.-smoothstep(.18,1.,d))*.32;',
    'outColor=vec4(.05,.065,.07,a);}'
  ].join('\n'));
  const shadowVP=gl.getUniformLocation(shadowProgram,'uVP'),shadowSize=gl.getUniformLocation(shadowProgram,'uSize');
  const quad=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]);
  const shadowVAOs=Array.from({length:6},(_,type)=>{
    const vao=gl.createVertexArray(),buffer=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,quad,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuffers[type]);
    gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,4,gl.FLOAT,false,32,0);gl.vertexAttribDivisor(3,1);
    gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,4,gl.FLOAT,false,32,16);gl.vertexAttribDivisor(4,1);
    return vao;
  });
  const particleProgram=program([
    '#version 300 es','precision highp float;',
    'layout(location=0) in vec4 aPosSize;',
    'layout(location=1) in vec4 aColor;',
    'uniform mat4 uVP;uniform float uPixel;',
    'out vec4 vColor;',
    'void main(){vec4 pos=uVP*vec4(aPosSize.xyz,1.);gl_Position=pos;',
    'gl_PointSize=clamp(aPosSize.w*uPixel/max(1.,pos.w),1.,90.);vColor=aColor;}'
  ].join('\n'),[
    '#version 300 es','precision highp float;',
    'in vec4 vColor;out vec4 outColor;',
    'void main(){float d=length(gl_PointCoord*2.-1.);',
    'float a=(1.-smoothstep(.12,1.,d))*vColor.a;',
    'outColor=vec4(vColor.rgb,a);}'
  ].join('\n'));
  const particleVP=gl.getUniformLocation(particleProgram,'uVP'),particlePixel=gl.getUniformLocation(particleProgram,'uPixel');
  const particleVAO=gl.createVertexArray(),particleBuffer=gl.createBuffer();
  gl.bindVertexArray(particleVAO);gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);
  gl.bufferData(gl.ARRAY_BUFFER,15000*8*4,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,32,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,32,16);
  const particles=new Float32Array(15000*8);

  function normalize(a){let k=Math.hypot(...a)||1;return a.map(v=>v/k);}
  function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
  function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
  function lookAt(eye,target) {
    let z=normalize(eye.map((v,i)=>v-target[i])),x=normalize(cross([0,0,1],z)),y=cross(z,x);
    return new Float32Array([
      x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,
      -dot(x,eye),-dot(y,eye),-dot(z,eye),1
    ]);
  }
  function perspective(aspect) {
    let f=1/Math.tan(Math.PI/6),n=1,fz=12000;
    return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(fz+n)/(n-fz),-1,0,0,2*fz*n/(n-fz),0]);
  }
  function multiply(a,b) {
    let o=new Float32Array(16);
    for(let c=0;c<4;c++)for(let r=0;r<4;r++){
      for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];
    }
    return o;
  }
  const state={
    ready:true,canvas:screen,view:'director',selected:-1,auto:true,
    yaw:-.85,pitch:.75,distance:3400,
    target:[2000,1300,20],desired:[2000,1300,20],
    aimYaw:-.85,aimPitch:.75,aimDistance:3400,
    last:0,lastPose:null,vp:null,shot:'establish',shotLabel:'เปิดสนาม · เห็นสองทัพ',
    scenePhase:'opening',shotAt:0,directorClock:0,shotHistory:[],hero:-1,
    bounds:null,interest:null,focus:null,boundsAt:-Infinity,manualUntil:0,
    freeEye:[2000,1300,38],freeYaw:0,freePitch:0,
    get status(){
      return ['walk','fly'].includes(this.view)
        ? (this.view==='walk'?'เดินสำรวจ':'บินสำรวจ')+' · WASD เคลื่อนที่ · ลากหันมุม'
        : (this.auto?'ผู้กำกับอัตโนมัติ':'กล้องอิสระ')+' · '+this.shotLabel;
    },
    get roaming(){return this.view==='walk'||this.view==='fly';},
    setAuto(enabled){
      this.auto=!!enabled;
      this.manualUntil=0;
      if(this.auto&&(this.view==='orbit'||this.roaming)){
        this.view='director';this.scenePhase='';this.shotAt=this.directorClock-8;
      }else if(!this.auto&&this.view==='director'){
        this.view='orbit';
      }
    },
    resetShot(){
      this.selected=-1;this.hero=-1;this.scenePhase='opening';this.shotAt=0;
      this.directorClock=0;this.shotHistory=[];
      this.bounds=null;this.interest=null;this.focus=null;this.boundsAt=-Infinity;
      this.last=0;this.manualUntil=0;
      this.shot='establish';this.shotLabel='เปิดสนาม · เห็นสองทัพ';
    },
    resetFollow(){this.selected=-1;if(this.view==='follow')this.view=this.auto?'director':'orbit';},
    selectNext(team=null){
      if(!sim.n)return -1;
      const start=this.selected;
      for(let d=1;d<=sim.n;d++){
        const i=(start+d+sim.n)%sim.n;
        if(sim.alive[i]&&(team===null||sim.team[i]===team)){
          this.selected=i;this.view='follow';this.auto=true;this.manualUntil=0;return i;
        }
      }
      this.selected=-1;
      if(this.view==='follow')this.view='director';
      return -1;
    },
    selectHero(point){
      if(this.hero>=0&&sim.alive[this.hero]&&
        Math.hypot(sim.x[this.hero]-point.x,sim.y[this.hero]-point.y)<300)return this.hero;
      let best=-1,score=Infinity;
      for(let i=0;i<sim.n;i++){
        if(!sim.alive[i])continue;
        const dx=sim.x[i]-point.x,dy=sim.y[i]-point.y;
        const weight=sim.type[i]===4?.54:sim.type[i]===5?.76:sim.type[i]===1?.83:1;
        const value=(dx*dx+dy*dy)*weight;
        if(value<score){score=value;best=i;}
      }
      this.hero=best;return best;
    },
    fit(){
      const b=this.bounds||battleFilmBounds(sim);
      const d=battleFilmDistance(b,screen.width/screen.height);
      this.desired=[b.center.x,b.center.y,17];
      this.aimDistance=Math.max(380,Math.min(9400,d));
      if(this.roaming)this.setView('overhead');
      if(this.auto)this.manualUntil=performance.now()+1150;
    },
    setView(name){
      if(!['director','orbit','overhead','side','ground','follow','walk','fly'].includes(name))return;
      const wasRoaming=this.roaming;
      this.view=name;this.manualUntil=0;this.boundsAt=-Infinity;
      if(name==='walk'||name==='fly'){
        this.auto=false;
        if(!wasRoaming){
          const b=battleFilmBounds(sim);
          const blue=b.teams[0].n?b.teams[0]:{x:b.center.x-200,y:b.center.y};
          const red=b.teams[1].n?b.teams[1]:{x:b.center.x+200,y:b.center.y};
          const dir=Math.atan2(red.y-blue.y,red.x-blue.x);
          this.freeEye=[
            Math.max(0,Math.min(W,blue.x+Math.cos(dir)*85)),
            Math.max(0,Math.min(H,blue.y+Math.sin(dir)*85)),
            name==='fly'?Math.max(135,Math.min(580,this.lastPose?.eye?.[2]||240)):36
          ];
          this.freeYaw=dir;this.freePitch=-.045;
        }
        if(name==='walk')this.freeEye[2]=36;
        else this.freeEye[2]=Math.max(42,this.freeEye[2]);
        this.shotLabel=name==='walk'?'เดินสำรวจสนาม':'บินสำรวจสนาม';
        return;
      }
      this.auto=name!=='orbit';
      if(name==='director'){
        this.scenePhase='';this.shotAt=this.directorClock-8;
      }
      if(name==='follow'&&!(this.selected>=0&&sim.alive[this.selected]))this.selectNext();
      if(name==='orbit') {
        // Retain the current world-space target, zoom and yaw, never snap to the centre.
        this.desired=[...this.target];
        this.aimYaw=this.yaw;this.aimPitch=this.pitch;this.aimDistance=this.distance;
      }
      if(wasRoaming){
        this.bounds=null;
        const b=battleFilmBounds(sim);
        this.desired=[b.center.x,b.center.y,17];
        this.aimDistance=battleFilmDistance(b,screen.width/screen.height);
      }
    },
    manualInput(){
      if(this.roaming)return;
      if(this.auto)this.manualUntil=performance.now()+2000;
    },
    orbit(dx,dy){
      if(this.roaming){
        this.freeYaw-=dx*.005;
        this.freePitch=Math.max(-1.27,Math.min(1.27,this.freePitch-dy*.004));
        return;
      }
      this.manualInput();
      this.aimYaw+=dx*.005;
      this.aimPitch=Math.max(.085,Math.min(1.49,this.aimPitch+dy*.004));
    },
    zoom(factor){
      if(this.roaming){
        // Wheel / pinch works as a forward/backward dolly when walking or flying.
        this.moveFree((factor-1)*2.0,0,0,.22);
        return;
      }
      this.manualInput();
      this.aimDistance=Math.max(70,Math.min(9600,this.aimDistance/Math.max(.2,Math.min(5,factor))));
    },
    moveFree(forward=0,strafe=0,vertical=0,dt=.15,sprint=false){
      if(!this.roaming)return;
      const magnitude=Math.hypot(forward,strafe);
      if(magnitude>1){forward/=magnitude;strafe/=magnitude;}
      const speed=(this.view==='fly'?470:200)*(sprint?2.1:1);
      const move= Math.min(.25,Math.max(0,dt))*speed;
      const yaw=this.freeYaw;
      const dx=Math.cos(yaw)*forward+Math.sin(yaw)*strafe;
      const dy=Math.sin(yaw)*forward-Math.cos(yaw)*strafe;
      this.freeEye[0]=Math.max(-250,Math.min(W+250,this.freeEye[0]+dx*move));
      this.freeEye[1]=Math.max(-250,Math.min(H+250,this.freeEye[1]+dy*move));
      if(this.view==='fly')this.freeEye[2]=Math.max(26,Math.min(1250,this.freeEye[2]+vertical*move));
      else this.freeEye[2]=36;
    },
    panBy(dx,dy){
      if(this.roaming){
        this.moveFree(-dy*.024,-dx*.024,0,.18);
        return;
      }
      this.manualInput();
      const scale=this.distance*.00145;
      const right=[-Math.sin(this.yaw),Math.cos(this.yaw)];
      const ahead=[Math.cos(this.yaw),Math.sin(this.yaw)];
      this.desired[0]=Math.max(-300,Math.min(W+300,this.desired[0]-(right[0]*dx+ahead[0]*dy)*scale));
      this.desired[1]=Math.max(-300,Math.min(H+300,this.desired[1]-(right[1]*dx+ahead[1]*dy)*scale));
    },
    project(x,y,z=0){
      if(!this.vp)return null;const m=this.vp;
      const w=m[3]*x+m[7]*y+m[11]*z+m[15];
      if(w<=0.01)return null;
      const sx=(m[0]*x+m[4]*y+m[8]*z+m[12])/w;
      const sy=(m[1]*x+m[5]*y+m[9]*z+m[13])/w;
      if(Math.abs(sx)>1.35||Math.abs(sy)>1.35)return null;
      return {x:(sx*.5+.5)*canvas.width,y:(.5-sy*.5)*canvas.height,w};
    },
    groundPoint(px,py){
      if(!this.lastPose)return null;
      const {eye,forward,right,up}=this.lastPose;
      const aspect=canvas.width/canvas.height,t=Math.tan(Math.PI/6);
      const nx=px/canvas.width*2-1,ny=1-py/canvas.height*2;
      const ray=normalize(forward.map((v,i)=>v+right[i]*nx*t*aspect+up[i]*ny*t));
      if(ray[2]>-.0001)return null;
      const k=-eye[2]/ray[2];
      if(k<0||k>16000)return null;
      return {x:eye[0]+ray[0]*k,y:eye[1]+ray[1]*k};
    },
    selectAt(px,py){
      let best=-1,d2=42*42;
      for(let i=0;i<sim.n;i++){
        if(!sim.alive[i])continue;
        const q=this.project(sim.x[i],sim.y[i],TYPES[sim.type[i]].r*2.15);
        if(!q)continue;
        const dx=q.x-px,dy=q.y-py,d=dx*dx+dy*dy;
        if(d<d2){d2=d;best=i;}
      }
      if(best>=0){this.selected=best;this.view='follow';this.auto=true;this.manualUntil=0;}
      return best;
    },
    updateCamera(now){
      const dt=this.last?Math.min(.08,Math.max(.001,(now-this.last)/1000)):.016;
      this.last=now;
      if(this.roaming){
        const eye=[...this.freeEye],yaw=this.freeYaw,pitch=this.freePitch;
        const forward=[Math.cos(yaw)*Math.cos(pitch),Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)];
        const right=normalize(cross(forward,[0,0,1])),up=cross(right,forward);
        const gaze=eye.map((v,i)=>v+forward[i]*250);
        this.lastPose={eye,forward,right,up};
        this.vp=multiply(perspective(screen.width/screen.height),lookAt(eye,gaze));
        this.shot=this.view;
        return;
      }
      if(now-this.boundsAt>270||!this.bounds){
        const b=battleFilmBounds(sim);
        const interest=battleFilmInterest(sim,b);
        this.bounds=b;
        if(this.focus){
          // Damped highlight targeting; rapid movement never causes a camera jump.
          this.focus={
            x:this.focus.x+(interest.focus.x-this.focus.x)*.27,
            y:this.focus.y+(interest.focus.y-this.focus.y)*.27
          };
        }else this.focus={...interest.focus};
        this.interest=interest;this.boundsAt=now;
      }
      const bounds=this.bounds,interest=this.interest||{intensity:0,shots:0,impact:0};
      if(running&&!intro)this.directorClock+=dt;
      let shot=this.view;
      if(this.view==='director'){
        const phase=sim.winner!==null?'aftermath':intro||!started?'opening':bounds.phase;
        const current={...bounds,phase};
        const age=Math.max(0,this.directorClock-this.shotAt);
        shot=battleFilmChooseShot(current,interest,this.shot,age,this.shotHistory);
        if(shot!==this.shot){
          this.shotHistory.push(this.shot);
          if(this.shotHistory.length>5)this.shotHistory.shift();
          this.shotAt=this.directorClock;this.hero=-1;
        }
        this.scenePhase=phase;
      }else if(this.view==='overhead')shot='establish';
      else if(this.view==='ground')shot='ground';
      else if(this.view==='side')shot='side';
      else if(this.view==='follow')shot='hero';
      else shot='flank';
      const focus=this.focus||bounds.hot;
      const framed={...bounds,hot:focus};
      if(this.view==='director'&&shot==='hero')this.selectHero(focus);
      if(shot!=='hero')this.hero=-1;
      if(this.view==='follow'&&!(this.selected>=0&&sim.alive[this.selected]))this.selectNext();
      const hero=this.view==='follow'?this.selected:this.hero;
      let plan=battleFilmPlan(framed,screen.width/screen.height,shot,sim,hero);
      if(this.view==='director'&&['impact','projectile','ground','hero','flank','side'].includes(shot)){
        const point=hero>=0&&shot==='hero'?{x:sim.x[hero],y:sim.y[hero]}:focus;
        const side=sim.count[0]>=sim.count[1]?1:-1;
        plan=battleFilmCompose(plan,screen.width/screen.height,point,side);
      }
      if(this.view==='orbit'){
        plan={...plan,target:[...this.desired],yaw:this.aimYaw,pitch:this.aimPitch,distance:this.aimDistance};
      }
      if(this.view==='director'&&sim.story){
        const m=sim.story,cue=m.cameraCue(sim),aspect=screen.width/screen.height;
        if(!started||intro)plan={...plan,target:[(m.gate.x+m.altar.x)/2,m.altar.y,24],yaw:aspect<1?-.10:-1.05,pitch:.79,distance:Math.max(820,760/Math.min(1,aspect)),label:'เปิดศึกปิดประตู'};
        else if(cue)plan={...plan,target:[cue.x,cue.y,24],yaw:aspect<1?-.18:-1.20,pitch:.48,distance:Math.max(310,250/Math.min(1,aspect)),label:'เหตุการณ์สำคัญของภารกิจ'};
        else plan={...plan,target:[(m.hold.x+m.altar.x)/2,m.altar.y,20],yaw:aspect<1?-.15:-1.08,pitch:.64,distance:Math.max(650,500/Math.min(1,aspect)),label:'แนวป้องกันและแท่นผนึก'};
      }
      this.shot=shot;this.shotLabel=plan.label;
      if(this.auto&&now>=this.manualUntil){
        this.desired=plan.target;this.aimYaw=plan.yaw;this.aimPitch=plan.pitch;this.aimDistance=plan.distance;
      }
      const k=1-Math.exp(-dt*1.82),turn=1-Math.exp(-dt*1.54);
      for(let i=0;i<3;i++)this.target[i]+=(this.desired[i]-this.target[i])*k;
      this.yaw+=Math.atan2(Math.sin(this.aimYaw-this.yaw),Math.cos(this.aimYaw-this.yaw))*turn;
      this.pitch+=(this.aimPitch-this.pitch)*turn;
      this.distance+=(this.aimDistance-this.distance)*(1-Math.exp(-dt*1.72));
      const yaw=this.yaw,pitch=this.pitch,d=this.distance;
      const dir=[Math.cos(yaw)*Math.cos(pitch),Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)];
      const eye=this.target.map((v,i)=>v+dir[i]*d);
      if(running&&sim.shake>0){
        const intensity=Math.min(5,sim.shake)*Math.min(1,d/220);
        eye[0]+=Math.sin(sim.tick*2.37)*intensity;
        eye[2]+=Math.sin(sim.tick*1.82)*intensity*.38;
      }
      const forward=normalize(this.target.map((v,i)=>v-eye[i]));
      const right=normalize(cross(forward,[0,0,1])),up=cross(right,forward);
      this.lastPose={eye,forward,right,up};
      this.vp=multiply(perspective(screen.width/screen.height),lookAt(eye,this.target));
    },
    frame(alpha, themeName, lowDetail) {
      if(lost)return false;
      const factor=lowDetail?.65:sim.count[0]+sim.count[1]>4500?.76:1;
      const w=Math.max(2,Math.round(canvas.width*factor/2)*2),h=Math.max(2,Math.round(canvas.height*factor/2)*2);
      if(screen.width!==w||screen.height!==h){screen.width=w;screen.height=h;}
      this.updateCamera(performance.now());
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
      gl.useProgram(skyProgram);
      const sky=themeName==='snow'?[.54,.67,.74]:themeName==='sand'?[.72,.66,.55]:[.49,.63,.67];
      gl.uniform3fv(skyLoc,sky);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);
      gl.useProgram(floorProgram);gl.bindVertexArray(floorVAO);
      gl.uniformMatrix4fv(floorVP,false,this.vp);gl.uniform1i(floorTheme,themeName==='snow'?2:themeName==='sand'?1:0);
      gl.uniform3fv(floorSky,sky);gl.drawArrays(gl.TRIANGLES,0,6);
      counts.fill(0);
      for(let i=0;i<sim.n;i++){
        if(!sim.alive[i])continue;
        const type=sim.type[i],index=counts[type]++*8,a=data[type];
        a[index]=sim.px[i]+(sim.x[i]-sim.px[i])*alpha;
        a[index+1]=sim.py[i]+(sim.y[i]-sim.py[i])*alpha;
        a[index+2]=sim.angle[i]||0;a[index+3]=0;
        a[index+4]=sim.team[i];
        a[index+5]=Math.min(1,sim.flash[i]*7);
        a[index+6]=running&&Math.abs(sim.x[i]-sim.px[i])+Math.abs(sim.y[i]-sim.py[i])>.1?1:0;
        a[index+7]=sim.attack[i]*3;
      }
      for(let k=0;k<6;k++){
        if(!counts[k])continue;
        gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuffers[k]);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data[k].subarray(0,counts[k]*8));
      }
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.disable(gl.CULL_FACE);
      gl.useProgram(shadowProgram);gl.uniformMatrix4fv(shadowVP,false,this.vp);
      for(let k=0;k<6;k++){
        if(!counts[k])continue;
        gl.uniform1f(shadowSize,TYPES[k].r*1.95);
        gl.bindVertexArray(shadowVAOs[k]);gl.drawArraysInstanced(gl.TRIANGLES,0,6,counts[k]);
      }
      gl.depthMask(true);gl.disable(gl.BLEND);gl.enable(gl.CULL_FACE);
      gl.disable(gl.CULL_FACE); // Primitive box winding varies; keep every lit face visible.
      gl.useProgram(mainProgram);
      gl.uniformMatrix4fv(mainVP,false,this.vp);
      gl.uniform1f(mainClock,sim.time);
      gl.uniform3fv(mainSky,sky);
      const simple=lowDetail||sim.count[0]+sim.count[1]>2800||this.distance>2400;
      for(let k=0;k<6;k++){
        if(!counts[k])continue;
        const detail=simple?0:1;
        gl.bindVertexArray(modelsVAO[k][detail]);
        gl.drawArraysInstanced(gl.TRIANGLES,0,models[k][detail].length/7,counts[k]);
      }
      // Animated shots and impacts share the same simulation time as the 2D view.
      let pn=0;
      function add(x,y,z,size,r,g,b,a) {
        if(pn>=15000)return;
        const j=pn++*8;
        particles[j]=x;particles[j+1]=y;particles[j+2]=z;particles[j+3]=size;
        particles[j+4]=r;particles[j+5]=g;particles[j+6]=b;particles[j+7]=a;
      }
      let s=sim.shots.a;
      for(let i=0;i<sim.shots.n;i++){
        const f=Math.min(1,Math.max(0,(s.age[i]-(!running?0:DT*(1-alpha)))/Math.max(.01,s.dur[i])));
        const x=s.sx[i]+(s.tx[i]-s.sx[i])*f,y=s.sy[i]+(s.ty[i]-s.sy[i])*f;
        const z=13+Math.sin(f*Math.PI)*(s.kind[i]===1?38:27);
        if(s.kind[i]===1){
          add(x,y,z,21,1,.86,.53,.94);
          add(x+(s.sx[i]-s.tx[i])*.020,y+(s.sy[i]-s.ty[i])*.020,z,13,.87,.87,.73,.5);
        }else{
          add(x,y,z,84,1,.56,.12,.95);
          add(x,y,z,29,1,.95,.68,1);
        }
      }
      let fx=sim.fx.a;
      for(let i=0;i<sim.fx.n;i++){
        if(lowDetail&&i%3!==0)continue;
        const x=fx.x[i],y=fx.y[i],life=Math.max(0,fx.life[i]/Math.max(.001,fx.max[i]));
        const kind=fx.kind[i],team=fx.team[i];
        const z=kind===2?12+fx.size[i]*.2:kind===3?5+fx.size[i]:2+life*5;
        add(x,y,z,kind===2?fx.size[i]*1.9:kind===3?25:14,
          kind>=2?1:kind===1?(team?.88:.28):.68,kind>=2?.56:kind===1?(team?.38:.66):.62,
          kind>=2?.23:kind===1?(team?.31:.96):.49,life*.75);
      }
      if(this.selected>=0&&sim.alive[this.selected]){
        const i=this.selected;
        add(sim.x[i],sim.y[i],TYPES[sim.type[i]].r*3.75,36,.95,.86,.34,.87);
      }
      if(pn){
        gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.disable(gl.CULL_FACE);
        gl.useProgram(particleProgram);gl.bindVertexArray(particleVAO);
        gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,particles.subarray(0,pn*8));
        gl.uniformMatrix4fv(particleVP,false,this.vp);gl.uniform1f(particlePixel,h*.95);
        gl.drawArrays(gl.POINTS,0,pn);
        gl.depthMask(true);gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null);gl.flush();
      return true;
    }
  };
  return state;
}

// Compose the WebGL view, in-canvas feedback and existing cinematic HUD into
// the single 2D canvas already registered with SimVerse. No second capture.
function drawBattle3D(alpha) {
  if(!battle3D||!battle3D.ready||!battle3D.frame(alpha,theme,low))return false;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.globalAlpha=1;
  ctx.drawImage(battle3D.canvas,0,0,canvas.width,canvas.height);
  if(sim.story)drawStoryGround((x,y,z)=>battle3D.project(x,y,z),true);
  const i=battle3D.selected;
  if(i>=0&&sim.alive[i]&&!intro&&sim.winner===null) {
    const p=battle3D.project(sim.x[i],sim.y[i],TYPES[sim.type[i]].r*3.7);
    if(p){
      const sc=Math.min(canvas.width/1100,canvas.height/720);
      const label=(sim.team[i]?'RED · ':'BLUE · ')+videoUnitName(sim.type[i])+'  '+Math.ceil(sim.hp[i])+' HP';
      ctx.save();ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.font='700 '+Math.max(12,16*sc)+'px system-ui';
      const max=Math.min(canvas.width*.65,360*sc),width=Math.min(max,ctx.measureText(label).width+22*sc);
      ctx.fillStyle='#0a171bc9';ctx.fillRect(p.x-width/2,p.y-44*sc,width,27*sc);
      ctx.fillStyle=sim.team[i]?'#ffb6aa':'#a9dcff';ctx.fillText(label,p.x,p.y-24*sc,max);ctx.restore();
    }
  }
  if(damageNumbers&&!low&&!intro){
    let nums=sim.nums.a;
    ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 '+Math.max(13,canvas.height/70)+'px system-ui';ctx.fillStyle='#fff1c8';
    for(let i=0;i<sim.nums.n;i++){
      const p=battle3D.project(nums.x[i],nums.y[i],15+(1-nums.life[i])*.4);
      if(!p)continue;ctx.globalAlpha=Math.min(1,nums.life[i]*2);
      ctx.fillText(String(Math.round(nums.dmg[i])),p.x,p.y);
    }
    ctx.restore();
  }
  if(sim.story)drawStoryOverlay(canvas.width,canvas.height);
  else if(intro)drawIntro(canvas.width,canvas.height);
  else if(sim.winner!==null&&outroEnabled)drawResult(canvas.width,canvas.height);
  else if(hud)drawHud(canvas.width,canvas.height);
  return true;
}
