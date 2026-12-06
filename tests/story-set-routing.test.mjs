import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-stage'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
const api=vm.runInContext('({buildStorySet,filmFrameAt,STORY_ROOM_LAYOUTS,storyStageWallParts})',context);

// Record the exact boxes supplied to the mesh builder. This catches a house or
// palace wing put over a route even if a separate navigation map is unchanged.
const buildings=[];
api.buildStorySet({
  box(x,y,z,width,depth,height,colour,rotation=0){
    if(z<.6&&height>2&&width>3&&depth>3)buildings.push({x,y,z,width,depth,height,rotation});
  },quad(){},tri(){},cylinder(){},ellipsoid(){}
});
const walls=api.STORY_ROOM_LAYOUTS.flatMap(room=>room.walls.flatMap(wall=>
  api.storyStageWallParts(wall).map(part=>({...part,rotation:0,room:room.id}))));
const frames=Array.from({length:context.STORY_FILM.duration*5+1},(_,i)=>api.filmFrameAt(i/5));
function actorHits(actor,solid,clearance){
  const bottom=actor.z||0,top=bottom+2.05*(actor.scale||1);
  if(top<=solid.z||bottom>=solid.z+solid.height)return false;
  const c=Math.cos(solid.rotation),s=Math.sin(solid.rotation),dx=actor.x-solid.x,dy=actor.y-solid.y;
  const x=Math.max(0,Math.abs(dx*c+dy*s)-solid.width/2);
  const y=Math.max(0,Math.abs(-dx*s+dy*c)-solid.depth/2);
  return x*x+y*y<clearance*clearance-1e-9;
}
function axes(rect){const c=Math.cos(rect.rotation),s=Math.sin(rect.rotation);return [[c,s],[-s,c]];}
function projectionRadius(rect,axis){
  const basis=axes(rect),dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
  return Math.abs(dot(basis[0],axis))*rect.width/2+Math.abs(dot(basis[1],axis))*rect.depth/2;
}
function rectanglesOverlap(a,b){
  return [...axes(a),...axes(b)].every(axis=>
    Math.abs((a.x-b.x)*axis[0]+(a.y-b.y)*axis[1])<projectionRadius(a,axis)+projectionRadius(b,axis)-1e-8);
}

test('every actor route clears the expanded residential buildings and palace wings',()=>{
  assert.ok(buildings.length>=40,'the routing check must include all expanded districts');
  for(const frame of frames)for(const actor of frame.actors){
    if(actor.visible===false)continue;
    for(const solid of buildings)assert.equal(actorHits(actor,solid,.2),false,
      `${actor.id} at ${frame.time.toFixed(1)} enters the building at ${solid.x},${solid.y}`);
  }
});

test('actors enter and leave enclosed rooms through real doors with body clearance',()=>{
  for(const frame of frames)for(const actor of frame.actors){
    if(actor.visible===false)continue;
    for(const wall of walls)assert.equal(actorHits(actor,wall,.22*(actor.scale||1)),false,
      `${actor.id} at ${frame.time.toFixed(1)} intersects the ${wall.room} wall at ${wall.x},${wall.y}`);
  }
});

test('both wagons keep their wheels and forward shafts clear of buildings and room walls',()=>{
  // Use the two physical envelopes from drawStoryCart: broad chassis/wheels
  // and narrow forward shafts. A single rectangle incorrectly gives the shaft
  // tips the wheel hub width, reporting collisions in empty space at corners.
  for(const frame of frames)for(const name of ['cart','supplyCart']){
    const cart=frame[name];if(!cart||cart.visible===false)continue;
    const rotation=cart.rotation||0,c=Math.cos(rotation),s=Math.sin(rotation);
    for(const part of [{forward:0,width:3.5,depth:3.04},{forward:2.3,width:1.95,depth:1.31}]){
      const footprint={x:cart.x+part.forward*c,y:cart.y+part.forward*s,width:part.width,depth:part.depth,rotation};
      for(const solid of [...buildings,...walls]){
        if(solid.z>2||(cart.z||0)>=solid.z+solid.height)continue;
        assert.equal(rectanglesOverlap(footprint,solid),false,
          `${name} at ${frame.time.toFixed(1)} intersects architecture at ${solid.x},${solid.y}`);
      }
    }
  }
});

test('all actors stay clear of the actual kitchen bench, cooking pedestal and reserve platform',()=>{
  const furniture=[];
  api.buildStorySet({box(x,y,z,width,depth,height,colour,rotation=0){
    if(['#987550','#8d7962','#886d47'].includes(colour)&&x>-16&&x<-10&&y>10&&y<14)
      furniture.push({x,y,z,width,depth,height,rotation});
  },quad(){},tri(){},cylinder(){},ellipsoid(){}});
  assert.equal(furniture.length,3,'test the actual three mesh footprints');
  // These are solid walking footprints even when the bench legs leave a gap.
  for(const frame of frames)for(const person of frame.actors){
    if(person.visible===false)continue;
    for(const solid of furniture)assert.equal(actorHits(person,{...solid,z:0,height:2},.30*(person.scale||1)),false,
      `${person.id} at ${frame.time} crosses kitchen furniture ${solid.x},${solid.y}`);
  }
});
