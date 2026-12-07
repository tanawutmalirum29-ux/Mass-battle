import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import vm from 'node:vm';

const clock=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');

// Produce the reading copy from the same timed lines and scene descriptions
// as the offline movie, so a revision never leaves an older script in the build.
export async function exportScreenplay(gameRoot,outputDirectory){
  const context=vm.createContext({});
  for(const name of ['story-gait','story-props','story-film','story-season']){
    const path=join(gameRoot,'js',name+'.js');
    vm.runInContext(await readFile(path,'utf8'),context,{filename:path});
  }
  const {premiere,plans,shots,dialogue}=vm.runInContext(
    '({premiere:STORY_FILM,plans:PLANNED_EPISODES,shots:FILM_SHOTS,dialogue:FILM_DIALOGUE})',context);
  const cast=new Map([...premiere.cast,...premiere.supportingCast].map(person=>[person.id,person.name]));
  const score=['# ประตูแห่งรุ่งอรุณ','', 'บทภาพยนตร์ 12 ตอน · เวลาที่ระบุเป็นเวลาภายในแต่ละตอนเมื่อเล่นที่ 1×',''];
  for(const episode of [premiere,...plans]){
    if(episode.duration<300)throw Error('ตอนที่ '+episode.episode+' สั้นกว่า 5 นาที');
    if(episode.narrator){
      // Plain text can go straight into a TTS tool without it reading cue labels or repeating subtitles.
      const reading=episode.scenes.map(scene=>scene.moments.flatMap(beat=>beat.readings.map(cue=>cue.text)).join('\n')).join('\n\n');
      await writeFile(join(outputDirectory,'Gate-of-Dawn-Episode-'+episode.episode+'-Narration.th.txt'),reading+'\n');
    }
    score.push('## ตอนที่ '+episode.episode+' · '+episode.title+' ('+clock(episode.duration)+')','',episode.synopsis,'');
    for(const scene of episode.scenes){
      score.push('### '+clock(scene.start)+'–'+clock(scene.end)+' · '+scene.title,'',scene.location,'');
      if(scene.moments){
        for(const beat of scene.moments){
          if(beat.readings){
            for(const line of beat.readings)score.push('- **'+clock(line.start)+' · '+line.speaker+'** '+line.text);
          }else score.push('- **'+clock(beat.start)+'** '+beat.description);
          const line=beat.subtitle;
          if(line)score.push('  - '+(beat.readings?'ซับบนจอ · ':'')+clock(line.start)+' · '+line.speaker+' “'+line.text+'”');
        }
      }else{
        score.push(scene.summary,'');
        const events=shots.map(shot=>[shot.start,'ภาพ · '+shot.label]);
        for(const [start,,speaker,text] of dialogue)events.push([start,cast.get(speaker)+' “'+text+'”']);
        for(const [at,text] of events.sort((a,b)=>a[0]-b[0])){
          if(at>=scene.start&&at<scene.end)score.push('- **'+clock(at)+'** '+text);
        }
      }
      score.push('');
    }
  }
  await writeFile(join(outputDirectory,'Gate-of-Dawn-Screenplay.th.md'),score.join('\n'));
}
