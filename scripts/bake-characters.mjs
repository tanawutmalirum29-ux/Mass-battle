// Regenerate the checked-in 2D views from the same poses and paint as WebGL.
// Uses only Node built-ins, including a small indexed-PNG writer.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {deflateSync} from 'node:zlib';
import vm from 'node:vm';

const game=fileURLToPath(new URL('../game/',import.meta.url));
const source=['engine','character-motion','character-models'].map(name=>readFileSync(game+'js/'+name+'.js','utf8')).join('\n');
const {makeFigureMesh,figurePoseTable,FIGURE_COLORS,FIGURE_CLIPS,figureFrameCount,PAINT}=
  vm.runInNewContext(source+'\n;({makeFigureMesh,figurePoseTable,FIGURE_COLORS,FIGURE_CLIPS,figureFrameCount,PAINT})',{Math,Float32Array,Uint16Array});
const directions=16, levels=10, supersample=2;
function palette(team,paintCount) {
  const table=[0,0,0];
  for(const hex of FIGURE_COLORS[team].slice(0,paintCount)) {
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    for(let n=0;n<levels;n++) {
      const value=.49+n*.093;
      for(const c of rgb)table.push(Math.min(255,Math.round(c*value)));
    }
  }
  for(let i=0;i<4;i++)table.push(28,33,41);
  return Buffer.from(table);
}
function poseVertices(mesh,bones) {
  const v=mesh.vertices, posed=new Float32Array(v.length);
  for(let i=0;i<v.length;i+=8) {
    const b=bones[v[i+7]];
    const nx=v[i+3]/(b[0]**2+b[4]**2+b[8]**2||1);
    const ny=v[i+4]/(b[1]**2+b[5]**2+b[9]**2||1);
    const nz=v[i+5]/(b[2]**2+b[6]**2+b[10]**2||1);
    for(let row=0;row<3;row++){
      const j=row*4;
      posed[i+row]=b[j]*v[i]+b[j+1]*v[i+1]+b[j+2]*v[i+2]+b[j+3];
      posed[i+3+row]=b[j]*nx+b[j+1]*ny+b[j+2]*nz;
    }
    posed[i+6]=v[i+6];
  }
  return posed;
}
function renderTile(v,indices,d,scale,outline,smooth) {
  const angle=d*2*Math.PI/directions,c=Math.cos(angle),s=Math.sin(angle);
  const screen=new Float32Array(v.length/8*4), factor=scale*supersample;
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let i=0,j=0;i<v.length;i+=8,j+=4) {
    const near=s*v[i]+c*v[i+1], x=c*v[i]-s*v[i+1], y=near*.79-v[i+2]*.613;
    screen[j]=x*factor;screen[j+1]=y*factor;screen[j+2]=near*.613+v[i+2]*.79;
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    let nx=c*v[i+3]-s*v[i+4],ny=s*v[i+3]+c*v[i+4],nz=v[i+5];
    let norm=Math.hypot(nx,ny,nz)||1;
    if(ny*.613+nz*.79<0)norm=-norm;
    nx/=norm;ny/=norm;nz/=norm;
    const mat=v[i+6], sun=Math.max(0,-nx*.48+ny*.48+nz*.733);
    let light=.59+sun*.62+nz*.065;
    if(mat>=PAINT.iron&&mat<=PAINT.gold)light+=.14*sun**6;
    if(mat>=PAINT.ember&&mat<=PAINT.eye)light=Math.max(1.02,light);
    const tone=(light-.49)/.093;
    screen[j+3]=1+mat*levels+Math.max(0,Math.min(levels-1,smooth?tone:Math.round(tone)));
  }
  const left=Math.floor(x0*scale)-2, top=Math.floor(y0*scale)-2;
  const width=Math.ceil(x1*scale)-left+2,height=Math.ceil(y1*scale)-top+2;
  const w=width*supersample,h=height*supersample,pixels=new Uint8Array(w*h),depth=new Float32Array(w*h).fill(-Infinity);
  for(let i=0;i<screen.length;i+=4){screen[i]-=left*supersample;screen[i+1]-=top*supersample;}
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i]*4,b=indices[i+1]*4,e=indices[i+2]*4,ax=screen[a],ay=screen[a+1];
    const bx=screen[b]-ax, by=screen[b+1]-ay, ex=screen[e]-ax, ey=screen[e+1]-ay;
    const area=bx*ey-by*ex;
    if(Math.abs(area)<.002)continue;
    const minX=Math.max(0,Math.floor(ax+Math.min(0,bx,ex))), maxX=Math.min(w-1,Math.ceil(ax+Math.max(0,bx,ex)));
    const minY=Math.max(0,Math.floor(ay+Math.min(0,by,ey))), maxY=Math.min(h-1,Math.ceil(ay+Math.max(0,by,ey)));
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      const dx=x+.5-ax,dy=y+.5-ay,u=(dx*ey-dy*ex)/area,t=(bx*dy-by*dx)/area;
      if(u<0||t<0||u+t>1)continue;
      const z=screen[a+2]+u*(screen[b+2]-screen[a+2])+t*(screen[e+2]-screen[a+2]);
      const pos=y*w+x;
      if(z>depth[pos]){
        depth[pos]=z;
        const paint=screen[a+3];
        pixels[pos]=smooth?Math.round(paint+u*(screen[b+3]-paint)+t*(screen[e+3]-paint)):paint;
      }
    }
  }
  const data=new Uint8Array(width*height);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const p=y*2*w+x*2, samples=[pixels[p],pixels[p+1],pixels[p+w],pixels[p+w+1]];
    const coverage=samples.filter(Boolean).length;
    if(coverage>=2) {
      // Retain fine details such as eyes and bow strings at tactical zoom.
      data[y*width+x]=samples.find((color,i)=>color&&samples.indexOf(color)<i)||samples.find(Boolean);
    }else{
      const neighbour=pixels[p-1]||pixels[p+2]||pixels[p-w]||pixels[p+2*w]||pixels[p+w-1]||pixels[p+w+2];
      if(coverage||neighbour)data[y*width+x]=outline+(coverage?3:1);
    }
  }
  return {width,height,left,top,data};
}
const crcTable=Array.from({length:256},(_,i)=>{
  let v=i;for(let n=0;n<8;n++)v=(v>>>1)^((v&1)?0xedb88320:0);return v>>>0;
});
function chunk(name,bytes) {
  const data=Buffer.from(bytes), packet=Buffer.alloc(data.length+12);
  packet.writeUInt32BE(data.length);packet.write(name,4);data.copy(packet,8);
  let crc=0xffffffff;
  for(const b of packet.subarray(4,-4))crc=(crc>>>8)^crcTable[(crc^b)&255];
  packet.writeUInt32BE((crc^0xffffffff)>>>0,packet.length-4);
  return packet;
}
function indexedPNG(width,height,rows,colors,outline) {
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=3;
  const alpha=Buffer.alloc(outline+4,255);alpha[0]=0;alpha.set([52,94,154,201],outline);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('PLTE',colors),
    chunk('tRNS',alpha),chunk('IDAT',deflateSync(rows,{level:9})),chunk('IEND',[])]);
}
const names=['zombie','knight','spearman','archer','giant','mage'];
mkdirSync(game+'art',{recursive:true});

for(const [k,name] of names.entries()) {
  const paintCount=k===0?FIGURE_COLORS[0].length:PAINT.eye+1,outline=1+paintCount*levels;
  const mesh=makeFigureMesh(k),poses=figurePoseTable(k),scale=k===4?20:16;
  const tiles=[],frames=[];let width=0,height=0;
  // The final sample of a loop is the first sample again. Only the mage channels.
  for(let frame=0;frame<figureFrameCount;frame++){
    const reused=Object.entries(FIGURE_CLIPS).find(([clip,range])=>
      (clip==='channel'&&k!==5&&frame>=range.first)||
      (['idle','walk','channel'].includes(clip)&&frame===range.first+range.intervals));
    if(reused){frames.push(frames[k!==5&&reused[0]==='channel'?0:reused[1].first]);continue;}
    const verts=poseVertices(mesh,poses[frame]),row=[];
    let x=0,rowHeight=0;
    for(let d=0;d<directions;d++) {
      // Organic meshes carry blended normals; hard armour faces still carry
      // identical corner normals. Preserve that distinction in every atlas.
      const tile=renderTile(verts,mesh.indices,d,scale,outline,true);
      row.push(x,height,tile.width,tile.height,tile.left,tile.top);
      tiles.push({...tile,x,y:height});
      x+=tile.width;rowHeight=Math.max(rowHeight,tile.height);
    }
    width=Math.max(width,x);height+=rowHeight;frames.push(row);
  }
  const data=Buffer.alloc((width+1)*height);
  for(const tile of tiles)for(let j=0;j<tile.height;j++) {
    data.set(tile.data.subarray(j*tile.width,(j+1)*tile.width),(tile.y+j)*(width+1)+1+tile.x);
  }
  // Both factions use the same indexed pixels. Only the PNG palette differs.
  // A 3-byte boundary lets the browser join the Base64 portions directly.
  const colors=palette(0,paintCount),split=Math.ceil((8+25+12+colors.length)/3)*3;
  const blue=indexedPNG(width,height,data,colors,outline);
  const redHeader=chunk('PLTE',palette(1,paintCount));
  const redPrefix=Buffer.from(blue.subarray(0,split));
  redHeader.copy(redPrefix,33);
  const output=[
    "'use strict';", '// Generated by scripts/bake-characters.mjs.',
    'FIGURE_ATLAS['+k+'] = {', '  scale: '+scale+',',
    '  headers: '+JSON.stringify([blue.subarray(0,split).toString('base64'),redPrefix.toString('base64')])+',',
    '  pixels: "'+blue.subarray(split).toString('base64')+'",',
    '  frames: [',frames.map(row=>'    ['+row+']').join(',\n'),'  ]','};',''
  ];
  writeFileSync(game+'art/'+name+'.js',output.join('\n'));
  console.log(name,width+' × '+height);
}
