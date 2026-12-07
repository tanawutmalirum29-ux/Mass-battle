import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';

const root=resolve(import.meta.dirname,'..'),lab=join(root,'voice-lab'),dest=join(lab,'vendor');
// Immutable upstream commits. Validate Git blob SHA-1 (integrity, not a signature)
// for every runtime asset, including the model and WASM, before saving it.
const sources=[
  {folder:'makham',repo:'wannaphong/MakHamTTS',commit:'237958fb966f46caecd1de423a366be6903e60eb',prefix:'webdemo/',files:{
    'g2p.js':'d135177fb91fd6eb06009792bcb58bb9b537cd6c','tokenizer.js':'6c0913637a3e5bdf493ae094a136c4f5dd871a49','normalizer.js':'e7a96a717916fb5a1c2f3fe7f6a9189aba704c2d',
    'config.json':'bfe279291cc711c323cedb8dafcd61fdbce9dca7','dict.json':'44aaae027b8d112d90bf37c6a9b6595fb76aa3e6','paradee_thai_int8.onnx':'34e69f1e2ae11c4f202767ff16e7ab186ed18bf9',
    'lib/ort.min.js':'f468e08cf333ec35dccb3f4cf3fc45cdf9a90ad4','lib/ort-wasm-simd-threaded.mjs':'07faf240b04ac8e8a9b2380fdfeeab7eeec1bc40','lib/ort-wasm-simd-threaded.wasm':'953ea9848710c57c57fe25fe49717b9d2efa68d4','lib/ort-wasm-simd-threaded.jsep.mjs':'5c66317a0fbf3b51f42b2ecdb554cc90827156af','lib/ort-wasm-simd-threaded.jsep.wasm':'6852071f6bd74f68fb6d907558373413666fd406',
    '../LICENSE':'261eeb9e9f8b2b4b0d119366dda99c6fd7d35c64'
  }},
  {folder:'pizza',repo:'anchpop/lexide',commit:'4b440f81e9d41b90b620c8d60f92776baefce44c',prefix:'pizza/lexide-speech/',files:{
    'assets.mjs':'7d8b2272b4dd6846ff092f1c0fe46587e4c63679','cache.js':'0ac3b506f73b9eaccba5e117bd99e299f828922b','catalog.js':'751ad4925a1c4675ba0c716bd7e4798be5a6ee67','index.js':'54fbcae3d408a9927bd03a84d30356881ec40d72','worker.js':'9f6cf883c9187329713d191f5423fcb23f921a01',
    'runtime.js':'18e22df84af53b8e2f8aa5c22f7bfe7d77e67496','runtime_bg.wasm':'b24f2dda09d865055c562e30237019e929eb9af9','frontend-tha.js':'f94b219adb350444fe9809e98f7be7b900abc4da','frontend-tha_bg.wasm':'443749a86e6f5bc868102fff2c67980f5a946bdf','frontend-notices.txt':'720c1fbd1c50bd056d3a725c7bec469e8fae2d59',
    'voices/2fb2a457e5cc48626c19c73a5449ea87c8e7fdc556446b54babb3c8bd49a3976.voca':'f9dcc2c222f5be9447e5b4157b42a249d8100f68'
  }}
];
const digest=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
for(const source of sources){
  for(const [path,sha] of Object.entries(source.files)){
    const local=join(dest,source.folder,path==='../LICENSE'?'LICENSE':path);
    let bytes;try{bytes=await readFile(local);}catch{}
    if(!bytes||digest(bytes)!==sha){
      const url='https://raw.githubusercontent.com/'+source.repo+'/'+source.commit+'/'+(path==='../LICENSE'?'LICENSE':source.prefix+path);
      const response=await fetch(url,{signal:AbortSignal.timeout(120000)});
      if(!response.ok)throw Error('Download failed '+url+' '+response.status);
      bytes=Buffer.from(await response.arrayBuffer());if(digest(bytes)!==sha)throw Error('Integrity mismatch '+path);
      await mkdir(dirname(local),{recursive:true});await writeFile(local,bytes);
    }
    console.log(source.folder+'/'+path,bytes.length);
  }
}
const modelNotice='Pizza TTS model weights: Apache License 2.0, https://huggingface.co/anchpop/pizza-tts . Browser distribution and front-end dictionary notices: see frontend-notices.txt and https://github.com/anchpop/lexide . MakHamTTS (Wannaphong Phatthiyaphaibun / PyThaiNLP): Apache 2.0, https://github.com/wannaphong/MakHamTTS . ONNX Runtime: MIT, https://github.com/microsoft/onnxruntime .';
await writeFile(join(dest,'NOTICE.txt'),modelNotice+'\n');
await copyFile(join(dest,'makham/LICENSE'),join(dest,'pizza/LICENSE-model-Apache-2.0.txt'));
const context=vm.createContext({});
for(const name of ['story-gait','story-props','story-film','story-season','story-drama-preview','story-voice']){
  const path=join(root,'game/js',name+'.js');vm.runInContext(await readFile(path,'utf8'),context,{filename:path});
}
const episodes=vm.runInContext('[STORY_FILM,...PLANNED_EPISODES,...DRAMA_PREVIEW_EPISODES].map(s=>({id:s.id,series:s.series,episode:s.episode,title:s.title,lines:s.id.startsWith("still-alive-")?storyVoiceScript(s).lines:storyVoiceLines(s)}))',context);
await writeFile(join(lab,'screenplay.json'),JSON.stringify(episodes));
console.log('Prepared local voice lab, '+episodes.length+' episodes.');
