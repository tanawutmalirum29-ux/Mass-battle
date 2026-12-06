'use strict';

// The film has its own authored clock. Sampling a frame never advances combat,
// rolls random numbers, or mutates a character. Seeking and recording therefore
// reproduce the same blocking, dialogue, camera and animation at any timestamp.
const FILM_DURATION=336;
const STORY_FILM = Object.freeze({
  id:'gate-of-dawn', episode:1, series:'ประตูแห่งรุ่งอรุณ', title:'ชามใบบิ่น', defaultActor:'child',
  duration:FILM_DURATION,
  titleCard:{byline:'ประตูแห่งรุ่งอรุณ · ตอนที่ 1',objectives:'ตลาดเช้า อรุณนคร',ending:'ติดตามตอนที่ 2 · เสียงจากโรงย้อม'},
  synopsis:'ตลาดเช้ากันชามขอบบิ่นไว้ให้คนเรือเจ้าประจำ เมื่อเกวียนของสายกับมะลิติดอยู่นอกประตู คนทั้งตลาดช่วยกันเว้นทางให้ แต่บนเกวียนมีมาแค่สองคน',
  cast: Object.freeze([
    {id:'king',name:'ราชาอัคริน',role:'king',description:'กษัตริย์ผู้เลือกปกป้องคนสุดท้าย แม้ต้องเสี่ยงเปิดประตูเมือง'},
    {id:'queen',name:'ราชินีมาลินี',role:'queen',description:'ดูแลผู้ลี้ภัย โรงพยาบาล และแบ่งอาหารจากคลังให้ครัวตลาด'},
    {id:'commander',name:'แม่ทัพศรัณย์',role:'commander',description:'ผู้บัญชาการแนวประตู ยอมออกจากที่ปลอดภัยเพื่อช่วยชาวบ้าน'},
    {id:'scout',name:'ริน',role:'scout',description:'พลลาดตระเวนผู้นำข่าวและพาเด็กกลับเข้าเมือง'},
    {id:'engineer',name:'ธาม',role:'engineer',description:'ช่างประตูผู้แยกเสียงกว้านออกจากเสียงเคาะที่ลอดกำแพง'},
    {id:'medic',name:'พิม',role:'healer',description:'หมอประจำเมือง รักษาคนเจ็บโดยไม่แบ่งฝ่าย'},
    {id:'enemyCommander',name:'แม่ทัพคราม',role:'enemy-commander',description:'นำทัพเหนือมาหาอาหาร หลังน้ำท่วมตัดเส้นทางส่งเสบียง'},
    {id:'mother',name:'สาย',role:'civilian',description:'ชาวบ้านบนเกวียนคันสุดท้าย ผู้ไม่ยอมปล่อยมือลูก'},
    {id:'child',name:'มะลิ',role:'child',description:'ลูกคนเรือ จำเสียงเคาะเรียกคนลงเรือของพ่อได้'},
    {id:'woundedEnemy',name:'ทหารเหนือ',role:'enemy',description:'ทหารบาดเจ็บที่ได้รับความช่วยเหลือ จำเสียงจากโรงย้อมริมฝั่งได้'}
  ].map(Object.freeze)),
  supportingCast:[
    {id:'store-guard',name:'ทหารคลังเสบียง',role:'soldier',description:'เก็บโล่ให้มือว่างก่อนยกเสบียง'},
    {id:'town-0',name:'ป้าแป้น',role:'civilian',description:'ช่างปั้นหม้อที่เก็บชามใบบิ่นไว้ให้ลูกค้าคนเดิม'},
    {id:'town-1',name:'ยายอุ่น',role:'civilian',description:'ช่างทอผ้าข้างแผงป้าแป้น'},
    {id:'town-2',name:'ช่างขนมปัง',role:'civilian',description:'แบ่งขนมปังให้คนเข้าเมืองและคนที่ยังมาไม่ถึง'}
  ],
  scenes: Object.freeze([
    {id:'living-city',title:'ของที่เก็บไว้ให้',start:0,end:23,location:'ตลาดเช้า',objective:'รู้จักเจ้าของชามผ่านคนที่รอเขาทุกเช้า',summary:'ยายอุ่นเห็นชามใบบิ่นตรงที่เดิม ป้าแป้นยังกันมันไว้ให้คนเรือ'},
    {id:'royal-choice',title:'สองคนบนเกวียน',start:23,end:46,location:'ทางน้ำและท้องพระโรง',objective:'เปิดทางให้เกวียนที่ยังค้างอยู่',summary:'สายกับมะลิรอข้างล้อที่จม รินขอเวลาให้สองแม่ลูก'},
    {id:'helping-hands',title:'มือที่เตรียมช่วย',start:46,end:70,location:'คลังอาหารและโรงพยาบาล',objective:'เตรียมอาหาร ทางอพยพ และที่รักษาคนเจ็บ',summary:'ราชินีเปิดคลังและให้ชาวเมืองช่วยกันเตรียมเสบียง'},
    {id:'other-side',title:'อีกฝั่งของความกลัว',start:70,end:96,location:'ค่ายทัพเหนือและแผงขนมปัง',objective:'ดูว่าอาหารมื้อเดียวถูกแบ่งอย่างไรที่ค่ายและที่ตลาด',summary:'ก้นถังที่ค่ายเหลือข้าวเพียงหยิบมือ ที่ตลาดช่างขนมปังต้องกันส่วนของคนที่มาไม่ทัน'},
    {id:'way-home',title:'รักษาทางกลับบ้าน',start:96,end:120,location:'ประตูเมือง',objective:'รักษาถนนให้ผู้ลี้ภัยเดินผ่านได้',summary:'ทหารตั้งแนวโล่ ช่างเตรียมประตู แต่ยังมีเกวียนตกค้าง'},
    {id:'last-wagon',title:'เกวียนคันสุดท้าย',start:120,end:146,location:'ถนนน้ำท่วมด้านนอก',objective:'ช่วยสายและมะลิ นำล้อเกวียนออกจากร่องถนน',summary:'รินพาเด็กลงจากเกวียน แม่ทัพและทหารช่วยกันออกแรง'},
    {id:'leave-no-one',title:'ไม่ทิ้งใคร',start:146,end:174,location:'ถนนและสะพานเข้าสู่เมือง',objective:'นำครอบครัวสุดท้ายผ่านสะพานกลับเข้าเมือง',summary:'เกวียนเริ่มเคลื่อน รินจูงเด็ก ขณะที่ศรัณย์คุ้มกันด้านหลัง'},
    {id:'under-the-gate',title:'ใต้เงาประตู',start:174,end:202,location:'แนวป้องกันประตู',objective:'ถอยแนวโล่และพาคนเจ็บเข้ากำแพง',summary:'ทุกคนเข้าถึงเมือง แต่เศษไม้จากการปะทะขัดกลไกประตู'},
    {id:'last-seconds',title:'วินาทีก่อนกำแพงแตก',start:202,end:228,location:'กว้านประตูเมือง',objective:'งัดเศษไม้ หมุนกว้าน และปิดประตูให้ทัน',summary:'ธาม ริน และศรัณย์ร่วมแรงจนประตูปิดได้สำเร็จ'},
    {id:'enemy-with-a-name',title:'คนที่ได้ยิน',start:228,end:252,location:'หอผู้ป่วยและลานด้านใน',objective:'ฟังสิ่งที่ทหารเหนือได้ยินระหว่างทาง',summary:'พิมพันแผลให้ทหารเหนือ เขาจำเสียงเคาะจากหลังโรงย้อมได้ แต่ไม่เคยเห็นเรือ'},
    {id:'saved-bowl',title:'ชามกลับมาอยู่ในมือใคร',start:252,end:300,location:'ทางเข้าตลาดและแผงเครื่องปั้น',objective:'ตามสายกับมะลิกลับไปหาชามที่ป้าแป้นเก็บไว้',summary:'ป้าแป้นรอฟังข่าว มะลิจำรอยบิ่นที่พ่อใช้นิ้วโป้งจับ และนึกถึงจังหวะเคาะเรือ'},
    {id:'answer',title:'เสียงที่สาม',start:300,end:FILM_DURATION,location:'แผงเครื่องปั้นและประตูที่ปิดอยู่',objective:'ฟังให้ครบสามเคาะก่อนสรุปว่าใครอยู่อีกฝั่ง',summary:'มะลิเคาะชามให้คนในตลาดฟัง เสียงเดียวกันดังกลับมาจากทางโรงย้อม สายยังไม่ให้ลูกออกไปตามลำพัง'}
  ].map(Object.freeze))
});

// Each line also directs its delivery and, for exchanges, the person listening.
const FILM_DIALOGUE = Object.freeze([
  [7,13,'town-1','วันนี้ยังตั้งใบบิ่นไว้หน้าร้านอีกหรือแป้น','question','town-0'],
  [14,22,'town-0','คนเรือเขาชอบใบนี้ นิ้วโป้งเขาลงรอยพอดี','warm','town-1'],
  [23,28,'child','แม่ ถ้าพ่อมาไม่ทันข้าวเช้าล่ะ','question','mother'],
  [29,35,'mother','ป้าแป้นรู้ว่าต้องเก็บใบไหนให้พ่อ','warm','child'],
  [36,40,'scout','ล้อจมถึงเพลา ข้าเห็นเด็กอยู่บนเกวียน','urgent','king'],
  [40,46,'king','เปิดไว้ ศรัณย์ ไปรับสองคนนั้นมา','firm','commander'],
  [49,56,'queen','ถุงนี้ให้ครัวตลาด เขารู้ว่าใครยังไม่ได้กิน','firm','store-guard'],
  [58,64,'medic','เตียงตรงประตู เอาของลงก่อน คนเจ็บจะได้ไม่ต้องอ้อม','firm'],
  [65,70,'queen','ข้าจะให้เขาเว้นทางตรงนี้ไว้','warm','medic'],
  [74,81,'woundedEnemy','ข้าเขย่าถังแล้ว ได้อยู่แค่นี้ขอรับ','concern','enemyCommander'],
  [82,88,'enemyCommander','เอาส่วนของข้าใส่หม้อ เด็กท้ายแถวได้หรือยัง','question','woundedEnemy'],
  [89,96,'town-2','แถวนี้ครบแล้ว เหลือสองชิ้นของคนข้างนอก','warm','town-5'],
  [99,106,'commander','ชิดขอบสะพาน ทิ้งช่องกลางไว้ให้ล้อ','firm'],
  [108,114,'engineer','ข้าจับกว้านอยู่ จะรอจนเจ้าให้เสียง','firm','commander'],
  [115,120,'scout','ตรงล้อข้างนั้น! ข้ายังเห็นสองแม่ลูกอยู่','urgent','commander'],
  [123,130,'mother','ข้าลองทั้งผลักทั้งดึงแล้ว เอาลูกลงที','urgent','scout'],
  [131,138,'scout','มะลิ มองหน้าข้า ก้าวมาทีละเท้า','warm','child'],
  [139,146,'commander','พอล้อพ้นมือข้า ค่อยผลักนะสาย','firm','mother'],
  [150,158,'commander','ไปเลย ข้าจะบังท้ายเกวียนเอง','firm','scout'],
  [160,166,'child','ริน มือข้าเปียกหมดแล้ว','concern','scout'],
  [168,174,'scout','บีบอีกทีสิ นั่นไง ยังจับกันอยู่','warm','child'],
  [181,187,'scout','สองแม่ลูกพ้นสะพานแล้ว!','urgent','engineer'],
  [188,195,'commander','คนนั้นยังลุกไม่ไหว พาเขาเข้ามาด้วย','urgent','woundedEnemy'],
  [196,202,'engineer','หยุดก่อน! มีไม้คาอยู่ในราง','urgent','scout'],
  [205,212,'king','ให้ธามได้ยินเสียงกว้าน ถอยให้เขาหน่อย','firm'],
  [213,219,'engineer','หลุดแล้ว ริน ค่อย ๆ ผ่อนมือ','firm','scout'],
  [220,226,'commander','ถอยเข้ามา ได้ยินเสียงลงกลอนแล้ว','firm'],
  [231,238,'woundedEnemy','เมื่อคืนที่โรงย้อม… ข้าได้ยินใครเคาะไม้','concern','medic'],
  [239,246,'queen','เจ้ามองเห็นเรือ หรือได้ยินแต่เสียง','question','woundedEnemy'],
  [247,252,'woundedEnemy','เสียงอย่างเดียว สองที แล้วเงียบไป','concern','queen'],
  [254,261,'mother','ลูกจำทางได้ด้วยหรือ ตลาดคนแน่นขนาดนี้','question','child'],
  [262,269,'child','เลี้ยวตรงน้ำพุ แล้วจะเห็นผ้าแดงของป้า','warm','mother'],
  [272,279,'town-0','มะลิ! ข้านึกว่าจะต้องเก็บชามนี้ข้ามคืนเสียแล้ว','warm','child'],
  [281,288,'child','พ่อยังไม่ได้กินเลยป้า อย่าเพิ่งเก็บนะ','concern','town-0'],
  [290,298,'mother','ลูกจำได้ไหม เวลาไม่มีใครได้ยินพ่อเรียก พ่อทำยังไง','question','child'],
  [301,308,'child','คนเรือเคาะสองทีก่อน แล้วเว้นให้คนฟังหันมา','firm','mother'],
  [312,317,'child','ทีสุดท้ายแปลว่า ยังรออยู่','warm','mother'],
  [322,327,'child','แม่… นั่นใครเคาะกลับมา','question','mother'],
  [327,332,'mother','แม่ก็ได้ยิน ทางโรงย้อม พรุ่งนี้เราไปฟังด้วยกัน','warm','child']
].map(Object.freeze));

const filmClamp = (value,low,high) => Math.min(high,Math.max(low,value));
const filmMix = (a,b,t) => a+(b-a)*t;
const filmEase = t => t*t*(3-2*t);
const filmAngle = (a,b,t) => a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const filmVector = (a,b,t) => a.map((v,i)=>filmMix(v,b[i],t));
const filmTime = (value,duration=STORY_FILM.duration) => Number.isFinite(value) ? filmClamp(value,0,duration) : 0;

// Thai spaces and punctuation mark phrase breaks. Allocate the subtitle's own
// time among the phrases once, leaving a longer silence at an ellipsis.
function filmSpeechPhrases([start,end,,text]) {
  const parts=Array.from(text.matchAll(/([^\s…!?.,]+)([\s…!?.,]*)/gu), ([,words,after])=>({
    letters:Math.max(1,words.replace(/\p{M}/gu,'').length), pause:after.includes('…')?.48:.16
  }));
  const letters=parts.reduce((sum,part)=>sum+part.letters,0);
  const duration=end-start-.38-parts.slice(0,-1).reduce((sum,part)=>sum+part.pause,0);
  let cursor=.16;
  return parts.map(({letters:count,pause})=>{
    const length=duration*count/letters;
    const phrase={start:cursor,length,beats:Math.max(1,Math.min(Math.round(length*3.8),Math.ceil(count/2.4)))};
    cursor+=length+pause;
    return phrase;
  });
}

const FILM_READINGS=new Map(FILM_DIALOGUE.map(line=>[line,filmSpeechPhrases(line)]));
const FILM_SPEAKERS=new Set(FILM_DIALOGUE.map(line=>line[2]));
function filmDelivery(line,time,listening=false) {
  const elapsed=time-line[0],remaining=line[1]-time;
  const weight=filmEase(filmClamp(Math.min(elapsed/(listening?.48:.28),remaining/.32),0,1));
  // A listener registers the speaker's accent a little later.
  const clock=elapsed-(listening?.18:0);
  const phrase=FILM_READINGS.get(line).find(p=>clock>=p.start&&clock<p.start+p.length);
  let accent=0,mouth=0,round=0;
  if(phrase) {
    const u=(clock-phrase.start)/phrase.length;
    accent=Math.sin(Math.PI*u)**2;
    if(!listening) {
      const beat=u*phrase.beats+.10*Math.sin(u*2*Math.PI);
      mouth=Math.sin(Math.PI*beat)**2*(.58+.42*accent)*weight;
      round=mouth*(.5+.5*Math.cos(beat*Math.PI));
    }
  }
  return {tone:line[4],listening,weight,accent:accent*weight,mouth,round};
}

// Every waypoint is [absolute seconds, east metres, north metres, optional z].
// Streets y=12/y=-14 and the central x=0 road avoid the modeled buildings.
// Bridge and gate crossings always stay inside the ten-metre gate opening.
const FILM_PATHS = Object.freeze({
  king:[[0,0,28],[181,0,28],[188,1.3,18],[201,1.3,-15],[208,1,-21],[246,1,-21],[258,2.6,-24,0,'stop'],[FILM_DURATION,2.6,-24]],
  queen:[[0,3,25],[38,3,25],[42,0,18],[44,0,15],[49,-19,15],[51,-19,18],[55,-19,18],[58,-19,12],[68,18,12],[71,19.4,6],[238,19.4,6],[241,18.4,2.3],[247,11,-2],[258,3.4,-16],[264,3.4,-20,0,'stop'],[FILM_DURATION,3.4,-20]],
  commander:[[0,-3,26],[44,-3,26],[49,.8,18],[70,.8,-14],[91,2,-24],[119,2,-24],[126,2,-43],[134,4.2,-66],[136,0,-65.2],[143,0,-65.2],[146,-2.8,-65.2],[166,-2.8,-40],[179,0,-27.2],[190,0,-25.2],[202,-1.5,-23],[224,-1.5,-23],[246,4,-24,0,'stop'],[FILM_DURATION,4,-24]],
  scout:[[0,0,-23],[19,0,17.8],[21,0,22.2],[23.5,0,24,0,'stop'],[44,0,24],[48,-1.2,18],[72,-1.2,-10],[94,-1.2,-24],[112,-1.2,-24],[116,-1.2,-31],[126,-1.2,-60],[140,-1.2,-60],[146,1.8,-60],[168,1.8,-31],[180,1.8,-19],[183,2.5,-22],[188,-3,-24],[191,-3,-24],[195,-3,-22],[200,-5,-22],[204,-5,-23.1],[235,-5,-23.1],[244,-3.1,-21],[251,-3.1,-21],[258,-3.1,-25,0,'stop'],[FILM_DURATION,-3.1,-25]],
  engineer:[[0,-4.25,-24.1],[24,-4.25,-24.1],[30,-5.4,-22],[195,-5.4,-22],[199,-3.6,-24.8],[211,-3.6,-24.8],[214,-4.25,-24.1],[230,-4.25,-24.1],[240,-4,-16],[250,-9,-16],[300,-9,-16]],
  medic:[[0,21,6],[55,21,6],[58,21,7.8,0,'stop'],[206,21,7.8],[210,17,7.8],[215,17,6],[237.35,17,6],[238,17.3,6],[241,16.3,2.3],[247,8.9,-2],[258,1.3,-16],[264,1.3,-20,0,'stop'],[FILM_DURATION,1.3,-20]],
  enemyCommander:[[0,0,-83],[96,0,-83],[139,0,-76],[146,0,-76],[173,0,-47],[244,0,-47],[253,-.5,-42,0,'stop'],[FILM_DURATION,-.5,-42]],
  mother:[[0,-1.8,-61],[139,-1.8,-61],[146,-1.9,-61.5],[158,-1.9,-47.5],[170,-1.9,-32.5],[182,-1.9,-16.5],[188,-1.9,-9],[198,-16,-9],[202,-16,-14],[252,-16,-14],[258,-22,-14],[262,-22,-10.1],[264,-23.1,-9],[271,-23.9,-6.25,0,'stop'],[FILM_DURATION,-23.9,-6.25]],
  child:[[0,1.5,-61.5],[137,1.5,-61.5],[146,2.6,-60],[168,2.6,-31],[180,2.6,-19],[186,2.6,-14],[194,-14,-14],[252,-14,-14],[258,-20,-14],[264,-20,-10],[270,-21.4,-7],[278,-22.7,-4.85,0,'stop'],[FILM_DURATION,-22.7,-4.85]],
  woundedEnemy:[[0,-3.8,-87],[73,-3.8,-87],[76,-1.1,-83,0,'stop'],[82,-1.1,-83],[96,-1.1,-83],[118,-1.1,-80],[146,-1.1,-75],[173,-1.1,-40],[187,-1.1,-27],[189,-1.1,-27],[191,-1.1,-23],[195,0,-14],[204,0,12],[211,17,12],[215,18,6],[238,18,6],[241,17,2.3],[247,9.6,-2],[258,2,-16],[264,2,-20,0,'stop'],[FILM_DURATION,2,-20]]
});

const FILM_MARKET_BOWL = {x:-22.94,y:-4.47,base:.77,radius:.225,height:.165};
const FILM_ACTIONS = Object.freeze({
  king:[{start:24,end:46,action:'talk',lookAt:'scout'},{start:205,end:212,action:'point',lookAt:'engineer'},{start:258,end:FILM_DURATION,action:'idle',lookAt:[0,-28,4]}],
  queen:[{start:49,end:56,action:'point',lookAt:[-17,18,1]},{start:73,end:90,action:'work',heldItem:'sack'},{start:94,end:110,action:'kneel'},{start:220,end:237,action:'kneel',lookAt:'woundedEnemy'},{start:238,end:264,action:'walk',lookAt:'woundedEnemy'},{start:264,end:FILM_DURATION,action:'idle',lookAt:'woundedEnemy'}],
  commander:[{start:33,end:39,action:'point',lookAt:'king'},{start:99,end:107,action:'point',lookAt:[0,-30,1]},{start:135,end:146,action:'work',lookAt:[0,-63,1]},{start:146,end:179,action:'shield',lookAt:[0,-85,1]},{start:179,end:196,action:'shield',lookAt:'woundedEnemy'},{start:202,end:224,action:'shield',lookAt:[0,-33,1]},{start:247,end:FILM_DURATION,action:'shield',lookAt:[0,-28,3]}],
  scout:[{start:25,end:33,action:'point',lookAt:'king'},{start:115,end:120,action:'point',lookAt:[0,-63,1]},{start:130,end:139,action:'kneel',lookAt:'child'},{start:146,end:180,action:'walk',handWith:'child',handSide:0,lookAt:'child'},{start:181,end:188,action:'wave',lookAt:'engineer'},{start:204,end:224,action:'pull',lookAt:[-4.95,-24.1,1.14]},{start:259,end:FILM_DURATION,action:'idle',lookAt:[0,-28,3]}],
  engineer:[{start:0,end:24,action:'work'},{start:106,end:115,action:'point',lookAt:'commander'},{start:195,end:212,action:'work',lookAt:[-4.3,-25.3,.8]},{start:212,end:226,action:'pull',lookAt:[-4.95,-24.1,1.14]},{start:252,end:278,action:'work',lookAt:[-9,-14,.5]},{start:279,end:300,action:'work',lookAt:[-9,-14,.5]}],
  medic:[{start:46,end:58,action:'work'},{start:58,end:63,action:'talk',lookAt:[16.3,3.7,1.3]},{start:63,end:65,action:'point',lookAt:[24.1,7.3,.7]},{start:65,end:71,action:'idle',lookAt:'queen'},{start:215,end:237,action:'kneel',lookAt:'woundedEnemy'},{start:238,end:269,action:'walk',handWith:'woundedEnemy',handSide:1,lookAt:'woundedEnemy'},{start:269,end:278,action:'kneel',lookAt:'woundedEnemy'}],
  enemyCommander:[{start:70,end:78,action:'idle',lookAt:[-3.6,-86.25,.3]},{start:78,end:84,action:'talk',lookAt:'woundedEnemy'},{start:84,end:88,action:'point',lookAt:[0,-28,3]},{start:88,end:96,action:'talk',lookAt:[0,-28,3]},{start:254,end:FILM_DURATION,action:'idle',lookAt:[0,-28,3]}],
  mother:[{start:8,end:35,action:'idle',lookAt:'child'},{start:120,end:146,action:'work',lookAt:[0,-63,.5]},{start:146,end:182,action:'walk'},{start:192,end:209,action:'kneel',lookAt:'child'},{start:279,end:320,action:'kneel',lookAt:'child'},{start:320,end:FILM_DURATION,action:'idle',lookAt:[0,-28,3]}],
  child:[{start:0,end:35,action:'idle',lookAt:'mother'},{start:123,end:138,action:'idle',lookAt:'scout'},{start:146,end:180,action:'walk',handWith:'scout',handSide:1,lookAt:'scout'},{start:192,end:209,action:'bow',lookAt:'mother'},{start:278,end:300,action:'idle',lookAt:'town-0'},{start:300,end:318,action:'tap',lookAt:[FILM_MARKET_BOWL.x,FILM_MARKET_BOWL.y,.94]},{start:318,end:FILM_DURATION,action:'idle',lookAt:[0,-28,3]}],
  woundedEnemy:[{start:70,end:73,action:'inspect',lookAt:[-3.6,-86.25,.3]},{start:76,end:82,action:'talk',lookAt:'enemyCommander'},{start:184,end:191,action:'kneel'},{start:215,end:237,action:'kneel',lookAt:'medic'},{start:238,end:269,action:'walk',handWith:'medic',handSide:0},{start:269,end:FILM_DURATION,action:'idle',lookAt:'medic'}]
});

const FILM_CART_PATH = [[0,0,-63],[146,0,-63],[158,0,-49],[170,0,-34],[182,0,-18],[188,0,-18],[195,-9,-14],[300,-9,-14]];
const FILM_SUPPLY_PATH = [[0,-17,18],[245,-17,18],[248,-17,12],[255,0,12],[274,0,-16,0,'stop'],[FILM_DURATION,0,-16]];

function filmPathSample(path,time,defaultHeading=Math.PI/2) {
  let distance=0, cycles=0, heading=defaultHeading;
  for(let i=0;i<path.length-1;i++) {
    const a=path[i],b=path[i+1],dx=b[1]-a[1],dy=b[2]-a[2];
    const length=Math.hypot(dx,dy),span=b[0]-a[0];
    const average=span>0?length/span:0;
    const stride=average>2.2?1.78:average>1?1.12:.80;
    if(time<b[0] || i===path.length-2) {
      const elapsed=span>0?filmClamp((time-a[0])/span,0,1):1;
      const stopping=b[4]==='stop';
      const p=stopping?1-(1-elapsed)**2:elapsed;
      const speed=time>=b[0]?0:average*(stopping?2*(1-elapsed):1);
      const direction=length>.001?Math.atan2(dy,dx):heading;
      const x=filmMix(a[1],b[1],p),y=filmMix(a[2],b[2],p);
      // The bridge deck sits 28 cm above the terrain; ramps blend smoothly.
      const onBridge=Math.abs(x)<5.7?filmClamp(Math.min((y+44.8)/1.2,(-31.2-y)/1.2),0,1):0;
      const z=filmMix(a[3]||0,b[3]||0,p)+.28*onBridge;
      return {x,y,z,heading:filmAngle(heading,direction,filmEase(filmClamp((time-a[0])/.35,0,1))),travel:distance+length*p,gaitCycles:cycles+length*p/stride,stride,speed,moving:length>.001&&time>=a[0]&&time<b[0],segmentStart:a[0]};
    }
    distance+=length; cycles+=length/stride;
    if(length>.001)heading=Math.atan2(dy,dx);
  }
  const last=path[path.length-1];
  return {x:last[1],y:last[2],z:last[3]||0,heading,travel:distance,speed:0,moving:false,segmentStart:last[0]};
}

function filmFormationAt(def,time) {
  return def.id.startsWith('north-')?time>=95&&time<225:def.id.startsWith('guard-')&&time>=96&&time<225;
}

// Start an errand before the film clock. The first visible frame is already
// partway through a real walking bout, including its planted-foot history.
// Coordinates specify the position at t=0 and later bends in the walkable road;
// elapsed time comes from distance and the person's pace, never from a cut cue.
function filmOngoingRoute(points,speed,preRoll) {
  const [x,y]=points[0],dx=points[1][0]-x,dy=points[1][1]-y,length=Math.hypot(dx,dy);
  const path=[[-preRoll,x-dx/length*speed*preRoll,y-dy/length*speed*preRoll]];
  let time=0;
  for(let i=1;i<points.length;i++){
    const distance=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    const last=i===points.length-1;
    time+=distance/speed*(last?2:1);
    path.push(last?[time,...points[i],0,'stop']:[time,...points[i]]);
  }
  path.push([300,...points.at(-1)]);
  return path;
}

const FILM_TRADES = {
  grower:   {name:'ชาวสวน',          garment:'vest',    hats:['straw']},
  weaver:   {name:'ช่างทอผ้า',       garment:'wrap',    hats:['braid','headwrap']},
  potter:   {name:'ช่างปั้นหม้อ',      garment:'apron',   hats:['kerchief','bun']},
  baker:    {name:'คนทำขนมปัง',      garment:'apron',   hats:['baker']},
  herbalist:{name:'คนเก็บสมุนไพร',    garment:'shawl',   hats:['bun','braid']},
  fisher:   {name:'ชาวประมง',        garment:'vest',    hats:['knit']},
  courier:  {name:'คนส่งสาร',        garment:'satchel', hats:['sidecap','kerchief']},
  porter:   {name:'คนขนเสบียง',      garment:'straps',  hats:['headwrap','knit']}
};

const FILM_DYES = [
  ['#b56c47','#624335','#e5bc85'],['#527f80','#304d57','#d0ba85'],
  ['#808649','#49593d','#e0c68e'],['#9b5264','#5c3d53','#e9bc9e'],
  ['#bc9349','#665336','#f0d4a2'],['#5c749c','#383f60','#cbb8a1'],
  ['#876d92','#4f465f','#d4bd96'],['#a75d45','#563e3d','#ddb67d']
];

// Cast a resident once, before planning footsteps. Each appearance channel
// uses the resident's permanent ID, independent of shot, draw order and LOD.
function filmVillager(id,trade,age='adult'){
  const job=FILM_TRADES[trade];
  const sample=channel=>storyMotionHash(id+':'+channel);
  const pick=(items,channel)=>items[Math.floor(sample(channel)*items.length)];
  const [cloth,dark,trim]=pick(FILM_DYES,'dye');
  const skin=pick(['#ae7657','#c48a66','#d59d77','#e1b38b','#bc805e'],'skin');
  const hair=pick(age==='elder'?['#afa598','#837c76','#b8ae9e']:['#40302d','#574033','#684c36','#352d2e'],'hair');
  const palette=Object.freeze({cloth,dark,trim,skin,hair});
  const scale=(age==='youth'?.80:age==='elder'?.95:1)*(.94+.13*sample('height'));
  const build=(age==='youth'?.86:.92)+.19*sample('build');
  const villager=Object.freeze({trade,age,build,garment:job.garment,hat:pick(job.hats,'hat'),
    face:Math.floor(sample('face')*4),beard:age!=='youth'&&sample('beard')>.74,palette});
  return {id,name:job.name,role:'civilian',scale,color:cloth,villager};
}

function filmActorDefinitions() {
  const actors=STORY_FILM.cast.map(c=>({...c,path:FILM_PATHS[c.id],actions:FILM_ACTIONS[c.id]||[],scale:c.role==='child'?.62:1,heading:c.id==='king'?-Math.PI/2:Math.PI/2}));
  // Each gear mark starts a continuous hand-to-belt/back transfer, sampled by film time.
  const equipment={commander:[[42,1],[133,0],[145,1],[272,0]],enemyCommander:[[94,1],[252,0]],woundedEnemy:[[94,1],[184,0]]};
  for(const def of actors)def.gear=equipment[def.id];
  // Ordinary foot traffic is already on its way when the camera arrives.
  // Two companion pairs share a comfortable pace; solo walkers pass along
  // separate bends. Irregular gaps and destinations avoid two marching files.
  // All bends remain on the road, bridge, gate opening and the town cross street.
  const refugees=[
    {pace:1.18,lead:8.6,route:[[1.15,-47.9],[.75,-42],[1.1,-32],[.9,-27],[1.6,-18],[3.9,-14.7],[15,-14.7],[15,-11.5]]},
    {pace:.98,lead:6.3,friend:2,route:[[-3.35,-54.1],[-3.15,-46],[-2.5,-39],[-2.6,-32],[-3.55,-26],[-3.55,-18],[-6.2,-14.7],[-15,-14.7],[-15,-11.5]]},
    {pace:.98,lead:9.1,friend:1,route:[[-4.3,-54.45],[-4.1,-46.35],[-3.45,-39.35],[-3.55,-32.35],[-4.5,-26.35],[-4.5,-18.35],[-7.15,-15.05],[-17,-15.05],[-17,-11.5]]},
    {pace:1.32,lead:7.4,route:[[3.1,-60.2],[3.35,-56.8],[2.15,-47.2],[1.8,-40.2],[2.6,-32],[3.6,-26],[3.65,-18.8],[5.4,-13.8],[17,-13.8],[17,-11.5]]},
    {pace:1.25,lead:10.7,route:[[-3.4,-66.8],[-3,-59.2],[-1,-52.8],[-.65,-43.8],[-.5,-35],[-.7,-25],[-.8,-19.2],[-4.5,-16.2],[-19,-16.2],[-19,-11.5]]},
    {pace:.99,lead:5.8,friend:6,route:[[3.1,-70.5],[3.3,-65.9],[3.25,-57],[2.7,-49],[2.25,-41],[2.55,-32],[.65,-26],[.75,-20],[4.7,-15.7],[19,-15.7],[19,-11.5]]},
    {pace:.99,lead:8.2,friend:5,route:[[4.08,-70.14],[4.28,-65.54],[4.23,-56.64],[3.68,-48.64],[3.23,-40.64],[3.53,-31.64],[1.63,-25.64],[1.73,-19.64],[5.68,-15.34],[21,-15.34],[21,-11.5]]},
    {pace:.94,lead:6.9,route:[[-4.05,-75.1],[-4.2,-66],[-4.15,-58.2],[-3.8,-48.5],[-3.45,-39],[-3.4,-31.5],[-3.55,-25.2],[-3.7,-20],[-7,-14.1],[-21,-14.1],[-21,-11.5]]},
    {pace:1.16,lead:9.8,route:[[-.75,-79.4],[-2.85,-69.5],[-2.95,-65.6],[-2.95,-58.2],[-1.55,-49.5],[-1.45,-40],[-1.45,-32],[-1.45,-25],[-1.1,-17],[-5.6,-12.8],[-23,-12.8],[-23,-11.5]]},
    {pace:1.09,lead:7.9,route:[[1.45,-81.7],[2.2,-72.6],[2.45,-66],[2.6,-57.8],[.2,-50],[.35,-41],[.15,-32],[.1,-25],[.1,-18],[5.5,-14.6],[23,-14.6],[23,-11.5]]}
  ];
  const roadTrades=['grower','herbalist','courier','fisher','potter','weaver','baker','porter','weaver','grower'];
  for(const [i,walk] of refugees.entries()) {
    const path=filmOngoingRoute(walk.route,walk.pace,walk.lead),arrival=path.at(-2)[0];
    const boxed=[0,4,7].includes(i),friend=walk.friend===undefined?null:'citizen-'+walk.friend;
    actors.push({...filmVillager('citizen-'+i,roadTrades[i],i===2?'youth':i===1||i===9?'elder':'adult'),path,heading:Math.PI/2,
      actions:[...(boxed?[{start:-walk.lead,end:arrival,action:'carry',heldItem:'box'},
        {start:arrival,end:arrival+2,action:'setdown',heldItem:'box'}]:[]),
        {start:arrival+2.6,end:arrival+7.3,action:friend?'talk':'inspect',lookAt:friend||[0,-28,1.5]}],
      attention:friend?[{start:-3.2+i*.31,end:5.7+i*.28,lookAt:friend},
        {start:13.8+i*.23,end:17.4+i*.29,lookAt:friend}]:[]});
  }
  // Gate defenders keep the center lane open until the final retreat.
  for(let i=0;i<8;i++) {
    const side=i%2?1:-1,row=Math.floor(i/2),x=side*4.7;
    const path=i<2?[[0,side*2.8,-21],[120,side*2.8,-21],[129,side*2.8,-49],[134,side*2.8,-66],[136,side*1.55,-62.6],[146,side*1.55,-62.6],[168,side*2.3,-37],[179,side*2.3,-26.4],[211,side*2.3,-26.4],[224,side*5.7,-18],[300,side*5.7,-18]]:[[0,x,-32-row*2.2],[174,x,-32-row*2.2],[190,x,-7.8-row*2.2],[252,x,-7.8-row*2.2],[260,x,-19.23-row*2.2,0,'stop'],[FILM_DURATION,x,-19.23-row*2.2]];
    actors.push({id:'guard-'+i,name:'ทหารอรุณนคร',role:'soldier',path,scale:1,heading:-Math.PI/2,gear:i<2?[[94,1],[134,0],[145,1],[272,0]]:[[94,1],[272,0]],actions:[{start:96,end:136,action:'shield',lookAt:[0,-75,1]},{start:136,end:146,action:i<2?'work':'shield',lookAt:[0,-63,1]},{start:146,end:225,action:'shield',lookAt:[0,-65,1]},{start:240,end:FILM_DURATION,action:'idle',lookAt:[0,-28,4]}]});
  }
  // Northern troops stop outside the threshold before the portcullis closes.
  for(let i=0;i<8;i++) {
    const side=i%2?1:-1,row=Math.floor(i/2),x=side*(2.3+row*.4),stop=-28.4-row*2.1;
    actors.push({id:'north-'+i,name:'ทหารเหนือ',role:'enemy',scale:1,gear:[[95+i*.25,1],[296+i*.2,0]],path:[[0,x,-86-row*3],[95,x,-86-row*3],[146,x,-75-row*2],[181,x,stop],[211,x,stop],[224,x,-32-row*2.1],[247,x,-43-row*2],[278+i*.47,x,-43-row*2],[296+i*.35,side*(4.7+row*.8),-47-row*2,0,'stop'],[300,side*(4.7+row*.8),-47-row*2]],heading:Math.PI/2,actions:[{start:181+i*.3,end:196+i*.3,action:i<2?'attack':'shield',lookAt:[x,-25,1]},{start:197,end:224,action:'shield',lookAt:[0,-25,1]},{start:250,end:FILM_DURATION,action:'idle',lookAt:[0,-28,4]}]});
  }
  // The ration crew stages the wagon inside the city. It never crosses the closed gate.
  for(let i=0;i<3;i++){
    const ox=i===0?-3.6:3.6,oy=i===2?-1.4:.4;
    // Join a single file behind the wagon after its last corner. Distances stay
    // fixed when it pauses, so porters cannot walk into the cart or one another.
    const distance=[5.2,6.9,3.5][i];
    const convoy=FILM_SUPPLY_PATH.filter(p=>p[0]>=245&&p[0]<=255).map(p=>[p[0],p[1]+ox,p[2]+oy]);
    convoy.push([260,0,12-28*5/19+distance],[274,0,-16+distance,0,'stop'],[FILM_DURATION,0,-16+distance]);
    const approach=i===0?[[241,-20.6,15]]:[];
    if(i===0){
      actors.push({...STORY_FILM.supportingCast[0],scale:1,heading:Math.PI/2,
        path:[[0,-15,13],[43,-15,13],[48,-15,16.8,0,'stop'],[54,-15,16.8],[59,-15,13.4,0,'stop'],[240,-15,13.4],...approach,...convoy],
        gear:[[0,1],[48,0]],actions:[{start:43,end:48,action:'shield'},
          {start:50,end:52,action:'pickup',heldItem:'sack'},{start:52,end:59,action:'carry',heldItem:'sack'},
          {start:59,end:61,action:'setdown',heldItem:'sack'},{start:238,end:240,action:'pickup',heldItem:'sack'},
          {start:240,end:300,action:'carry',heldItem:'sack'}]});
      continue;
    }
    const x=-15+i*1.3,depart=45.3+i*2.2,pickup=depart+3.4,carry=pickup+2.2,unload=carry+3.7;
    actors.push({...filmVillager('porter-'+i,'porter'),
      path:[[0,x,16],[depart,x,16],[pickup,x,18,0,'stop'],[carry,x,18],[unload,x,16,0,'stop'],
        [240,x,16],...approach,...convoy],
      actions:[{start:pickup,end:carry,action:'pickup',heldItem:'sack'},
        {start:carry,end:unload,action:'carry',heldItem:'sack'},
        {start:unload,end:unload+2,action:'setdown',heldItem:'sack'},
        {start:unload+3,end:unload+6,action:'talk',lookAt:i===1?'porter-2':'porter-1'},
        {start:238,end:240,action:'pickup',heldItem:'sack'},
        {start:240,end:300,action:'carry',heldItem:'sack'}],heading:Math.PI/2});
  }
  // The shop routines predate the establishing shot. Some neighbours are in
  // mid-stride, others already browsing, and return trips continue through the
  // market cut. Separate aisles keep the fountain and evacuation lane clear.
  const market=[
    {y:-3.4,to:-.4,depart:-2.3,arrive:2.6,returnAt:13.4,homeAt:17.6,again:24.1,stopAt:28.0,rest:-4.8,clear:43.1},
    {y:-.9,to:-3.2,depart:-6.7,arrive:-1.8,returnAt:3.2,homeAt:7.2,again:14.8,stopAt:18.3,rest:-4.1,clear:49.4},
    {y:1.6,to:3.5,depart:-1.1,arrive:3.2,returnAt:10.7,homeAt:14.4,again:22.7,stopAt:26.6,rest:-3.1,clear:55.8},
    {y:-3.4,to:-.5,depart:2.8,arrive:6.3,returnAt:18.2,homeAt:22.6,again:30.0,stopAt:34.2,rest:-4.5,clear:47.3},
    {y:-.9,to:2.2,depart:-4.8,arrive:.2,returnAt:8.6,homeAt:12.8,again:20.1,stopAt:24.7,rest:-5.1,clear:61.5},
    {y:1.6,to:-.9,depart:-.7,arrive:3.9,returnAt:6.1,homeAt:10.2,again:17.3,stopAt:21.4,rest:-2.8,clear:57.2},
    {y:-3.4,to:-1.4,depart:-1.8,arrive:1.8,returnAt:4.3,homeAt:8.6,again:18.9,stopAt:22.6,rest:-4.6,clear:51.7},
    {y:-.9,to:1.9,depart:-5.6,arrive:-.9,returnAt:5.9,homeAt:9.7,again:25.0,stopAt:29.2,rest:-3.9,clear:65.2}
  ];
  const marketTrades=['potter','weaver','baker','grower','herbalist','courier','fisher','porter'];
  for(const [i,errand] of market.entries()){
    const x=-22.5+[0,.88,1.69,2.54,3.38,4.32,5.15,5.96][i],drift=i%2?.07:-.07,friend='town-'+(i%2?i-1:i+1);
    const boxed=i===0||i===4,settled=errand.clear+6.5+(i%3)*.7,resume=i===0?258:279+i*1.13;
    // A baker prepares the two reserved portions while a courier collects a
    // crate. They take separate aisles and pause within reach of the counter.
    const bakeryTrip=i===2?[[72,x,errand.rest],[74,x,-1.65],[81,-13.12,-1.65],
      [86,-13.12,-5.32,0,'stop'],[104,-13.12,-5.32],[109,-13.12,-1.65],[116,x,-1.65],[119,x,errand.rest,0,'stop']]:
      i===5?[[77,x,errand.rest],[80,x,-.35],[85,-14.42,-.35],[91,-14.42,-5.33,0,'stop'],
        [98,-14.42,-5.33],[105,-14.42,-.35],[111,x,-.35],[115,x,errand.rest,0,'stop']]:[];
    actors.push({...filmVillager('town-'+i,marketTrades[i],i===1?'elder':i===5?'youth':'adult'),heading:i%2?Math.PI:0,
      path:[...(errand.depart>0?[[-8.4,x,errand.y]]:[]),[errand.depart,x,errand.y],[errand.arrive,x+drift,errand.to,0,'stop'],
        [errand.returnAt,x+drift,errand.to],[errand.homeAt,x,errand.y,0,'stop'],
        [errand.again,x,errand.y],[errand.stopAt,x+drift,errand.to,0,'stop'],
        [errand.clear,x+drift,errand.to],[settled,x,errand.rest,0,'stop'],...bakeryTrip,[resume,x,errand.rest],
        [resume+7.5,x,errand.y,0,'stop'],[300,x,errand.y]],
      actions:[{start:-9,end:errand.depart,action:boxed?'work':i%3===0?'talk':'idle',lookAt:friend},
        ...(i===2?[{start:86,end:89,action:'work',lookAt:[-13.12,-5.9,1.1]},{start:89,end:96,action:'talk',lookAt:'town-5'}]:[]),
        ...(i===5?[{start:91,end:96,action:'idle',lookAt:'town-2'},{start:96,end:98,action:'pickup',heldItem:'box'},{start:98,end:115,action:'carry',heldItem:'box'},{start:115,end:117,action:'setdown',heldItem:'box'}]:[]),
        ...(boxed?[{start:errand.depart,end:errand.arrive,action:'carry',heldItem:'box'},
          {start:errand.arrive,end:errand.arrive+2,action:'setdown',heldItem:'box'}]:[]),
        {start:errand.arrive+2.2,end:errand.arrive+5.7,action:i===2?'work':i%3===1?'inspect':'talk',lookAt:i===2?[-25,errand.to,1.1]:friend},
        {start:errand.homeAt+.6,end:errand.homeAt+3.8,action:i%2?'talk':'work',lookAt:i%2?friend:[-25,errand.y,1]},
        {start:errand.stopAt+.4,end:errand.stopAt+4.1,action:boxed?'work':'inspect',lookAt:friend},
        {start:settled+.4,end:settled+4.6,action:'idle',lookAt:[0,-28,2]},
        {start:resume+8,end:300,action:i===1?'wave':i%2?'talk':'work',lookAt:i===0?'child':friend},
        {start:300+i*.2,end:318,action:'idle',lookAt:'child'},
        {start:318+i*.4,end:FILM_DURATION,action:'idle',lookAt:[0,-28,3]}],
      attention:[{start:errand.depart,end:errand.arrive,lookAt:[-25,errand.to,1.1]},
        {start:errand.returnAt,end:errand.homeAt,lookAt:friend},
        {start:errand.again,end:errand.stopAt,lookAt:[-25,errand.to,1.1]}]});
  }
  // Residents inhabit the new outer districts. Each stays on a short, clear
  // neighbourhood route; errands do not flood the central dramatic action.
  const westTrades=['grower','weaver','porter','herbalist','potter'];
  const eastTrades=['fisher','baker','courier','weaver','potter'];
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const id='district-'+(side<0?'west':'east')+'-'+i,x=side*43+(i%2?1:-1)*.95;
    const distance=i===0?9.3:i===2?10.8:3+(i%3)*.45,longErrand=i===0||i===2;
    const y=18+i*10.5,otherY=y+(i%2?-1:1)*distance,depart=[-2.7,-10.4,-.9,-4.8,-7.7,-1.5][i]-(side>0?1.1:0);
    const arrive=depart+(longErrand?distance*2/(1.34+i*.015):5.1+(i%3)*.7),pause=arrive+8.2+i*.9;
    const home=pause+(longErrand?distance*2/(1.32+(i%3)*.05):5.3),second=home+13.7+i*.8;
    const secondSpan=longErrand?distance*2/1.35:5.5,finalSpan=longErrand?distance*2/1.4:6.4;
    const final=Math.min(280+(i*2.3+(side>0?1.1:0))%11,299.2-finalSpan);
    const resident=i===5?{id,name:'ชาวย่านพักอาศัย',role:'guard',scale:1.03,color:'#758b92'}:
      filmVillager(id,(side<0?westTrades:eastTrades)[i],i===3?'elder':i===1&&side>0?'youth':'adult');
    actors.push({...resident,heading:side<0?Math.PI:0,
      path:[[depart,x,y],[arrive,x,otherY,0,'stop'],[pause,x,otherY],[home,x,y,0,'stop'],
        [second,x,y],[second+secondSpan,x,otherY,0,'stop'],[final,x,otherY],[final+finalSpan,x,y,0,'stop'],[300,x,y]],
      actions:[{start:arrive+.5,end:pause-.8,action:i%3===0?'talk':i%3===1?'inspect':'work',lookAt:[side*49,otherY,1.2]},
        {start:home+.8,end:home+4.5,action:'idle',lookAt:[side*37,y,1.4]},
        {start:second+secondSpan+.5,end:second+secondSpan+5.5,action:'work',lookAt:[side*49,otherY,1.1]},
        ...(i===2?[{start:depart,end:arrive,action:'carry',heldItem:'box'}]:[])],
      attention:[{start:depart,end:arrive,lookAt:[side*49,otherY,1.2]}]});
  }
  const promenadeTrades=['herbalist','potter','grower','courier'];
  for(const [i,x] of [-61,-28,28,61].entries()){
    const depart=[-3.1,-1.4,-9.6,-4.7][i],y=68+(i%2?.85:-.85),destination=x+(i%2?1:-1)*4.2;
    actors.push({...filmVillager('promenade-'+i,promenadeTrades[i],i===0?'elder':'adult'),heading:i%2?0:Math.PI,
      path:[[depart,x,y],[depart+6.2,destination,y,0,'stop'],[depart+18.7,destination,y],
        [depart+25.4,x,y,0,'stop'],[282+i*1.7,x,y],[292+i*.9,destination,y,0,'stop'],[300,destination,y]],
      actions:[{start:depart+7,end:depart+15,action:i%2?'talk':'inspect',lookAt:[destination,74,1.4]}]});
  }
  return actors;
}

const FILM_ACTORS = filmActorDefinitions();
const FILM_CAST_BY_ID=new Map(FILM_ACTORS.map(def=>[def.id,def]));
for(const [index,def] of FILM_ACTORS.entries()){
  const resident=def.villager&&STORY_FILM.supportingCast.find(actor=>actor.id===def.id);
  if(resident){def.name=resident.name;def.featured=true;}
  const firstFoot=(index*7+Math.floor(index/3))%2;
  def.steps=storyPlanSteps(def.path,def.role,def.scale,firstFoot,time=>{
    const pos=filmPathSample(def.path,time,def.heading),pose=filmActionAt(def,time,pos),clip=pose.clip;
    const heading=filmFacing(def,time,pos,pose,filmTargetAt(clip?.lookAt,time));
    const style=storyGaitStyle({role:def.role,action:pose.action,speed:pos.speed,heldItem:clip?.heldItem,
      handWith:clip?.handWith,formation:filmFormationAt(def,time),bandaged:def.id==='woundedEnemy'&&time>=224,
      hurrying:def.id==='scout'&&time<21,backpedal:Math.cos(heading-pos.heading)<-.2});
    return {...pos,heading,style};
  },def.id);
}

// A shot owns its subject. A different speaker does not steal the camera.
// A follow shot is evaluated from an actor's authored path, not frame-to-frame
// smoothing state, so the first preview after a seek is already correct.
const FILM_SHOTS = [
  {start:0,end:5,eye:[128,-130,108],endEye:[91,-98,73],target:[0,28,6],endTarget:[-2,26,5],fov:47,label:'ภาพเปิดอรุณนคร · ย่านเมือง พระราชวัง และกำแพงชั้นนอก'},
  {start:5,end:13,eye:[-21.9,-10.5,3.1],endEye:[-21.7,-8.6,2.7],target:[-22.25,-1.6,1.15],fov:52,label:'ทางเดินตลาด · ผ้าทอ เตาขนม และแผงเครื่องปั้น'},
  {start:13,end:23,eye:[-21.25,-6.8,2.2],endEye:[-21.55,-6.35,1.95],target:[-22.8,-3.2,1.15],fov:50,label:'ชามใบบิ่นของคนเรือ · ป้าแป้นกับยายอุ่น'},
  {start:23,end:35,eye:[.55,-54.6,2.25],endEye:[.12,-55.85,1.82],target:[-.15,-61.4,1.12],endTarget:[-.25,-61.4,1.05],fov:43,label:'สายกับมะลิ · ข้างล้อเกวียน'},
  {start:35,end:40,location:'พระราชวัง',eye:[4.5,21,3.5],target:[0,25.5,1.3],fov:47,label:'รินรายงานหน้าท้องพระโรง'},
  {start:40,end:46,eye:[4,20,3.6],endEye:[3.2,21,3.2],target:[0,26.7,1.4],fov:43,label:'การตัดสินใจของราชา'},
  {start:46,end:48,follow:'queen',offset:[7,-9,4],fov:48,label:'ราชินีเปิดคลังอาหาร'},
  {start:48,end:54,eye:[-13.4,20.8,2.6],endEye:[-13.7,20.5,2.4],target:[-15.2,16.8,.97],fov:54,label:'ทหารเก็บโล่แล้วยกถุงเสบียงข้างเกวียน'},
  {start:54,end:58,eye:[-10.8,12.1,2.65],endEye:[-11.4,11.7,2.6],target:[-15.9,15.6,1.0],fov:51,label:'ขนถุงเสบียงออกจากเกวียน'},
  {start:58,end:65,eye:[16.3,3.7,2.6],endEye:[16.5,4,2.5],target:[20.7,7.3,1.0],fov:58,label:'โรงพยาบาล · ทุกคนเตรียมช่วย'},
  {start:65,end:70,follow:'queen',offset:[-3.5,3.8,3.1],fov:53,label:'ประตูหอผู้ป่วย · เว้นทางให้คนเจ็บและขบวนอาหาร'},
  {start:70,end:77,eye:[-5.5,-82.35,3.45],endEye:[-5.3,-82.5,3.15],target:[-3.2,-85.9,.82],fov:54,label:'ก้นถังเสบียงในค่ายเหนือ'},
  {start:77,end:83,eye:[3.2,-89,2.9],target:[-.8,-83.5,1.2],fov:49,label:'ทหารนำข่าวเสบียงไปบอกแม่ทัพ'},
  {start:83,end:89,follow:'enemyCommander',offset:[-6,8,4],fov:43,label:'แม่ทัพคราม · เหตุผลของการบุก'},
  {start:89,end:96,eye:[-16.8,-7.75,2.55],endEye:[-16.35,-7.9,2.45],target:[-13.62,-5.36,1.26],fov:46,label:'ขนมปังสองชิ้นที่ยังเก็บไว้'},
  {start:96,end:109,eye:[3.8,-17,7],target:[0,-30,1.5],fov:52,label:'กล้องประจำประตู · แนวโล่และทางอพยพ'},
  {start:109,end:120,follow:'scout',offset:[8,4,5],fov:48,label:'รินพบเกวียนคันสุดท้าย'},
  {start:120,end:133,eye:[9,-72,4.5],target:[0,-63,1.2],fov:45,label:'เกวียนติดร่อง · ครอบครัวที่ตกค้าง'},
  {start:133,end:146,eye:[-9,-67,4],endEye:[-7.5,-66,3.7],target:[0,-62,1.1],fov:46,label:'ช่วยกันยกเกวียน'},
  {start:146,end:160,follow:'child',offset:[3.2,5.4,2.55],fov:49,label:'ติดตามมะลิและรินกลับประตู'},
  {start:160,end:174,eye:[3.5,-20,6],target:[0,-39,1.5],fov:51,label:'กล้องรอหน้าประตู · เห็นทุกคนข้ามสะพาน'},
  {start:174,end:187,eye:[3,-20,8],target:[0,-31,1.5],fov:52,label:'ประตูและแนวป้องกันในภาพเดียว'},
  {start:187,end:202,eye:[3.5,-36,3.1],target:[0,-26,1.3],fov:51,label:'แนวโล่ถอย · คนเจ็บผ่านธรณีประตู'},
  {start:202,end:214,eye:[-7,-17,5],target:[-3.5,-24,1.2],fov:46,label:'กว้านประตู · ร่วมแรงงัดเศษไม้'},
  {start:214,end:228,eye:[1,-18,7],endEye:[2,-16,8],target:[0,-28,1.2],fov:48,label:'ประตูปิด · ได้ยินเสียงลงกลอน'},
  {start:228,end:238,eye:[18.7,1.5,2.65],target:[18.4,6.2,1.0],fov:58,label:'หมอและราชินีช่วยทหารเหนือ'},
  // Face the ambulance doorway from its clear centre, then dolly east only
  // after the trio leaves the hospital garden. The far end clears the gate
  // guards, while the lower target keeps their joined hands and soles visible.
  {start:238,end:252,follow:'woundedEnemy',offset:[.7,-4.2,2.65],endOffset:[2.6,-4.2,2.65],
    moveStart:245.5,moveEnd:248.5,targetOffset:[.25,0,.97],fov:53,label:'เดินไปด้วยกัน · คนเจ็บ หมอ และราชินี'},
  {start:252,end:262,eye:[-23.8,-10.3,3.5],target:[-17,-14,1.1],endTarget:[-20.7,-12.8,1],fov:51,label:'สองแม่ลูกเลี้ยวเข้าตลาด'},
  {start:262,end:272,eye:[-24.5,-4.9,2.75],endEye:[-25,-5.3,2.5],target:[-21.3,-9,.95],endTarget:[-21.9,-6.1,.95],fov:54,label:'ผ่านน้ำพุ · มะลิจำทางได้'},
  {start:272,end:281,eye:[-19.5,-7.1,2.6],target:[-22.5,-4.4,1.1],fov:55,label:'ป้าแป้นเห็นคนที่กลับมา'},
  {start:281,end:290,eye:[-21,-6.4,1.65],endEye:[-21.3,-6.3,1.55],target:[-22.7,-4.72,.98],fov:48,label:'มะลิจำรอยบิ่น'},
  {start:290,end:300,eye:[-19.8,-7.4,2.4],target:[-22.6,-5.1,1.08],fov:47,label:'สายถามถึงจังหวะที่หายไป'},
  {start:300,end:312,eye:[-24.21,-4.25,1.53],endEye:[-24.08,-4.22,1.45],target:[-22.76,-4.68,1.02],fov:44,label:'ปลายนิ้วกับปากชาม · สองเคาะแรก'},
  {start:312,end:318,eye:[-24.8,-4.48,1.62],target:[-22.7,-4.75,1.04],fov:45,label:'มะลิรอแล้วจึงเคาะครั้งที่สาม'},
  {start:318,end:322,eye:[2.3,-17.2,2.7],target:[0,-28,3.9],fov:47,label:'เสียงตอบลอดประตูที่ยังปิด'},
  {start:322,end:FILM_DURATION,eye:[-19.7,-7.8,2.7],endEye:[-18.9,-8.1,2.92],target:[-22.55,-5.05,1.04],fov:48,label:'สองแม่ลูกฟังจนเสียงเงียบ'}
];

// The same instants drive the child's fingertips and the near/far audio.
const FILM_BOWL_KNOCKS = [309,309.55,314.1];
const FILM_ANSWER_KNOCKS = [319.1,319.65,321.6];
const FILM_EFFECT_CUES = [
  {at:144,duration:4,type:'dust',x:0,y:-63,z:.15,intensity:1.2},
  {at:177,duration:2.5,type:'dust',x:0,y:-29,z:.3,intensity:.6},
  {at:183,duration:1,type:'spark',x:2,y:-27,z:1.2,intensity:1},
  {at:188,duration:1,type:'spark',x:-2,y:-27,z:1.1,intensity:.9},
  {at:193,duration:3,type:'dust',x:-3.5,y:-26,z:.6,intensity:.7},
  {at:211,duration:2,type:'dust',x:-3.5,y:-25.8,z:.3,intensity:.6},
  {at:223,duration:4,type:'dust',x:0,y:-28,z:.25,intensity:1.4}
];

function filmSceneIndex(time) {
  return filmIndexAt(STORY_FILM.scenes,time);
}

// Editing scenes are camera cuts; the story beats stay independent.
// Normalize exactly like frame sampling, including the last frame of the episode.
function filmIndexAt(items,time) {
  const index=items.findIndex(item=>time<item.end);
  return index<0?items.length-1:index;
}
function filmShotInfo(shots,index,time) {
  const shot=shots[index];
  return {index,number:index+1,total:shots.length,start:shot.start,end:shot.end,
    duration:shot.end-shot.start,elapsed:time-shot.start,remaining:shot.end-time,label:shot.label};
}
function filmShotIndex(value) {
  return filmIndexAt(FILM_SHOTS,filmTime(value));
}

// A cut can ship before its set exists. The description is part of the
// picture, so both graphics backends and Studio capture see the same board.
function filmBoardFrame(story,sceneIndex,shots,index,time,description,subtitle){
  const scene=story.scenes[sceneIndex];
  return {time,sceneIndex,scene,shotIndex:index,shot:filmShotInfo(shots,index,time),
    board:{location:scene.location,description},actors:[],subtitle,
    objective:scene.objective||scene.title,finished:time>=story.duration};
}

function filmLookTarget(target,positions,poses) {
  if(Array.isArray(target))return target.slice();
  const subject=positions[target];
  if(!subject)return null;
  const def=FILM_CAST_BY_ID.get(target),pose=poses[target];
  const restHeight=def.role==='child'?1.82:1.87;
  const posture=action=>action==='kneel'?-.42:action==='inspect'?-.26:action==='work'?-.10:0;
  // Match the rig's rise out of a crouch when another actor follows its face.
  let offset=posture(pose.action);
  if(pose.start>0&&pose.actionTime<.28){
    const prior=filmActionAt(def,Math.max(0,pose.start-.001));
    offset=filmMix(posture(prior.action),offset,filmEase(pose.actionTime/.28));
  }
  return [subject.x,subject.y,subject.z+(restHeight+offset)*def.scale];
}

function filmActionAt(def,time,pos=filmPathSample(def.path,time,def.heading)) {
  const clip=def.actions.find(c=>time>=c.start&&time<c.end);
  const line=FILM_DIALOGUE.find(cue=>cue[2]===def.id&&time>=cue[0]&&time<cue[1]);
  let action=clip?.action||(pos.moving?(pos.speed>2.2?'run':'walk'):'idle');
  let start=clip?.start??pos.segmentStart;
  if(!clip){
    for(const previous of def.actions)if(previous.end<=time&&previous.end>start)start=previous.end;
    if(!pos.moving)for(const spoken of FILM_DIALOGUE)if(spoken[2]===def.id&&spoken[1]<=time&&spoken[1]>start)start=spoken[1];
  }
  if(line&&!pos.moving&&action==='idle'){action='talk';start=Math.max(start,line[0]);}
  // Stationary work/ceremonial clips must not freeze a moving lower body or
  // make a character kneel while sliding along a path to their next mark.
  if(pos.moving&&['kneel','bow','work','pull'].includes(action))action=pos.speed>2.2?'run':'walk';
  return {action,start,clip,actionTime:Math.max(0,time-start)};
}

function filmGearAt(track,time) {
  if(!track)return null;
  let last=0;
  for(const [at,next] of track){
    if(time<at)break;
    const age=time-at;
    if(age<1.6){
      return {sword:filmMix(last,next,filmEase(filmClamp(age/.95,0,1))),
        shield:filmMix(last,next,filmEase(filmClamp((age-.55)/1.05,0,1)))};
    }
    last=next;
  }
  return {sword:last,shield:last};
}

function filmTargetAt(target,time) {
  if(typeof target!=='string')return target;
  const partner=FILM_CAST_BY_ID.get(target),point=filmPathSample(partner.path,time,partner.heading);
  return [point.x,point.y];
}

function filmFacingGoal(pos,pose,lookAt) {
  if(!lookAt||(pos.moving&&pose.action!=='shield'))return pos.heading;
  const dx=lookAt[0]-pos.x,dy=lookAt[1]-pos.y;
  if(Math.hypot(dx,dy)<=.1)return pos.heading;
  return Math.atan2(dy,dx);
}

function filmFacing(def,time,pos,pose,lookAt) {
  const goal=filmFacingGoal(pos,pose,lookAt),start=Math.max(pos.segmentStart,pose.start);
  const weight=filmClamp((time-start)/.38,0,1);
  if(!start||weight===1)return goal;
  const before=start-.000001,prior=filmPathSample(def.path,before,def.heading),action=filmActionAt(def,before,prior);
  const previous=filmFacingGoal(prior,action,filmTargetAt(action.clip?.lookAt,before));
  return filmAngle(previous,goal,filmEase(weight));
}

function filmFrameAt(value) {
  const time=filmTime(value),sceneIndex=filmSceneIndex(time),scene=STORY_FILM.scenes[sceneIndex];
  const line=FILM_DIALOGUE.find(cue=>time>=cue[0]&&time<cue[1]);
  const subtitle=line?{speaker:line[2],text:line[3],start:line[0],end:line[1]}:null;
  const shotIndex=filmShotIndex(time),shot=FILM_SHOTS[shotIndex];
  if(shot.description)return filmBoardFrame(STORY_FILM,sceneIndex,FILM_SHOTS,shotIndex,time,shot.description,subtitle);
  const knock=FILM_BOWL_KNOCKS.find(at=>time>=at&&time<at+.45);
  const answer=FILM_ANSWER_KNOCKS.find(at=>time>=at&&time<at+.55);
  const positions={},poses={};
  for(const def of FILM_ACTORS){
    const pos=filmPathSample(def.path,time,def.heading);
    positions[def.id]=pos;poses[def.id]=filmActionAt(def,time,pos);
  }
  const actors=FILM_ACTORS.map(def=>{
    const pos=positions[def.id],pose=poses[def.id],clip=pose.clip,speaking=subtitle?.speaker===def.id;
    const lookAt=filmLookTarget(clip?.lookAt,positions,poses);
    const attention=def.attention?.find(c=>time>=c.start&&time<c.end);
    let gazeTarget=filmLookTarget(attention?.lookAt,positions,poses),gazeWeight=1;
    const partner=speaking?line[5]:line?.[5]===def.id?line[2]:null;
    const partnerPos=positions[partner];
    const nearby=partnerPos&&Math.hypot(partnerPos.x-pos.x,partnerPos.y-pos.y)<8;
    // A named actor rests between lines. Extras and directed takes can still
    // improvise their conversation when there is no screenplay performance.
    let performance=FILM_SPEAKERS.has(def.id)?null:undefined;
    if(speaking||nearby){
      performance=filmDelivery(line,time,!speaking);
      if(nearby&&!lookAt&&!gazeTarget){
        gazeTarget=filmLookTarget(partner,positions,poses);gazeWeight=performance.weight;
      }
    }
    const heading=filmFacing(def,time,pos,pose,lookAt),footwork=storyStepsAt(def.steps,time,pos,heading,def.scale);
    const previous=pose.start>0&&pose.actionTime<.28?filmActionAt(def,Math.max(0,pose.start-.001)):null;
    const blend=previous&&previous.action!==pose.action?{previousAction:previous.action,previousActionTime:previous.actionTime}:{};
    const handholdWeight=clip?.handWith?filmEase(filmClamp(Math.min((time-clip.start)/.45,(clip.end-time)/.35),0,1)):undefined;
    return {id:def.id,name:def.name,role:def.role,x:pos.x,y:pos.y,z:pos.z,heading,action:pose.action,actionTime:pose.actionTime,travel:pos.travel,gaitCycles:pos.gaitCycles,stride:pos.stride,footwork,gear:filmGearAt(def.gear,time),moving:pos.moving,speed:pos.speed,backpedal:pos.moving&&Math.cos(heading-pos.heading)<-.2,handWith:clip?.handWith,handSide:clip?.handSide,handholdWeight,scale:def.scale,color:def.color,villager:def.villager,featured:def.featured,visible:true,speaking,performance,lookAt,gazeTarget,gazeWeight,formation:filmFormationAt(def,time),heldItem:clip?.heldItem,bandaged:def.id==='woundedEnemy'&&time>=224,...blend};
  });
  const p=filmEase(filmClamp((time-shot.start)/(shot.end-shot.start),0,1));
  let eye,target;
  if(shot.follow){
    const subject=positions[shot.follow];
    const move=filmEase(filmClamp((time-(shot.moveStart??shot.start))/((shot.moveEnd??shot.end)-(shot.moveStart??shot.start)),0,1));
    const offset=filmVector(shot.offset,shot.endOffset||shot.offset,move),aim=shot.targetOffset||[0,0,1.2];
    eye=[subject.x+offset[0],subject.y+offset[1],subject.z+offset[2]];
    target=[subject.x+aim[0],subject.y+aim[1],subject.z+aim[2]];
  }else{
    eye=filmVector(shot.eye,shot.endEye||shot.eye,p);
    target=filmVector(shot.target,shot.endTarget||shot.target,p);
  }
  let gateOpen=1;
  if(time>=211&&time<224)gateOpen=1-filmEase((time-211)/13);
  else if(time>=224)gateOpen=0;
  const wagon=filmPathSample(FILM_CART_PATH,time),supplies=filmPathSample(FILM_SUPPLY_PATH,time);
  const effects=FILM_EFFECT_CUES.flatMap((cue,i)=>time>=cue.at&&time<cue.at+cue.duration?[{id:'film-fx-'+i,type:cue.type,x:cue.x,y:cue.y,z:cue.z,age:time-cue.at,duration:cue.duration,intensity:cue.intensity,seed:i+1}]:[]);
  return {
    time,sceneIndex,scene,shotIndex,
    shot:filmShotInfo(FILM_SHOTS,shotIndex,time),
    actors,camera:{eye,target,fov:shot.fov,label:shot.label},subtitle:subtitle||(answer!==undefined||knock!==undefined?
      {speaker:'เสียง',text:answer!==undefined?'ก๊อก… จากอีกฟากของประตู':'แก๊ง… ที่ขอบชาม',start:answer??knock,end:(answer??knock)+.55}:null),objective:scene.objective,gateOpen,
    locationCard:shot.location && time-shot.start<3 ? {text:shot.location,age:time-shot.start} : null,
    looseSack:time<50 ? [-15,17.24] : time>=61 && time<238 ? [-15,12.96] : null,
    cart:{x:wagon.x,y:wagon.y,z:wagon.z,rotation:wagon.heading,travel:wagon.travel,broken:time<146,loaded:time<185,visible:true},
    supplyCart:{x:supplies.x,y:supplies.y,z:supplies.z,rotation:supplies.heading,travel:supplies.travel,broken:false,loaded:true,visible:true},
    mood:time<96?'dawn':time<228?'tension':'hope',effects,
    goalState:{civiliansSafe:time>=182,gateSecured:time>=224,woundedTreated:time>=238,truce:false,suppliesDelivered:false,signalHeard:time>=FILM_ANSWER_KNOCKS.at(-1),complete:time>=STORY_FILM.duration},
    title:time>=FILM_DURATION-4?STORY_FILM.title:null,finished:time>=STORY_FILM.duration
  };
}

class CinematicStory {
  constructor(story=STORY_FILM,shots=FILM_SHOTS,frameAt=filmFrameAt){
    this.story=story;this.shots=shots;this.frameAt=frameAt;this.time=0;
  }
  get duration(){return this.story.duration;}
  get shotIndex(){return filmIndexAt(this.shots,this.time);}
  get sceneIndex(){return filmIndexAt(this.story.scenes,this.time);}
  get finished(){return this.time>=this.duration;}
  seek(seconds){this.time=filmTime(seconds,this.duration);return this.sample();}
  step(dt){if(Number.isFinite(dt)&&dt>0)this.time=filmTime(this.time+dt,this.duration);return this.sample();}
  sample(seconds=this.time){return this.frameAt(filmTime(seconds,this.duration),this.story);}
  restart(){return this.seek(0);}
}

globalThis.STORY_FILM=STORY_FILM;
globalThis.CinematicStory=CinematicStory;
