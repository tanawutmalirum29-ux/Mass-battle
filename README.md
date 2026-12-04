# Mass Battle · SimVerse Edition

**เวอร์ชัน 2.6.0** — เกมจำลองการรบของทัพน้ำเงินและทัพแดง จัดทหารผสม เลือกรูปขบวน แล้วดูการต่อสู้พร้อมเสียงสนามรบ รองรับทหารรวมสูงสุด **10,000 นาย** และนำเข้า [SimVerse Studio](https://github.com/tanawutmalirum29-ux/SimVerse) ผ่าน GitHub Game Library ได้

ตัวละครทั้ง 6 คลาสใช้โมเดลและท่าทางชุดเดียวกันในมุมบน 2D และสนาม 3D พลธนูดึงสายก่อนปล่อยลูกธนู ยักษ์ยกค้อนแล้วทิ้งน้ำหนัก และจอมเวทยกคทาร่ายผนึกในภารกิจ Death Gate ดูเครื่องแต่งกายของแต่ละฝ่ายได้ในแท็บ **วางทัพเอง** หรือซูมเข้าระหว่างเล่น

พัฒนาต่อจาก `Mass-Battle-SimVerse-v1.6(1).html` โดยแยกระบบรบ การวาด เสียง และการเชื่อมต่อ Studio ออกจากกัน เกมที่พร้อมเปิดอยู่ใน **`game/index.html`** ไม่ต้อง build ก่อนเล่น และไม่ใช้ CDN ฟอนต์ออนไลน์ หรือไฟล์เสียงที่ต้องดาวน์โหลดระหว่างเล่น

## เริ่มเล่น

1. ดาวน์โหลด repository ทั้งชุด แล้วเปิด `game/index.html` ในเบราว์เซอร์ หรือใช้ static web server เปิดโฟลเดอร์ `game/`
2. กด **จัดทัพ → ฉากสำเร็จรูป** เพื่อเลือกหนึ่งใน 9 ฉาก หรือกำหนดจำนวนทหารและรูปขบวนของแต่ละทีม แล้วกด **สร้างกองทัพ**
3. กด **เริ่มรบ** เกมจะเล่นฉากเปิดก่อนต่อสู้เมื่อเปิดตัวเลือกฉากเปิดไว้
4. แตะภายในสนามหรือปุ่มเปิดเสียงสด หากเบราว์เซอร์ยังรออนุญาตเสียง
5. ใช้ **หยุด / เล่นต่อ** เพื่อพักเกม และ **เริ่มใหม่** เพื่อคืนกองทัพเดิมพร้อม Seed เดิม

หากต้องการไฟล์เดียวสำหรับส่งต่อ ให้ใช้ `npm run build` แล้วเปิด `dist/Mass-Battle-SimVerse-v2.6.0.html` ได้โดยไม่ต้องมีไฟล์ประกอบ

## การจัดกองทัพและควบคุม

| ทหาร | บทบาท |
| --- | --- |
| ซอมบี้ | เคลื่อนที่ไว เหมาะกับการรุมจำนวนมาก |
| อัศวิน | เกราะและโล่ ลดความเสียหายที่ได้รับ |
| พลหอก | ระยะประชิดไกลกว่าและต้านแรงผลัก |
| พลธนู | ยิงธนูและถอยรักษาระยะ |
| ยักษ์ | พลังชีวิตสูง โจมตีกระแทกเป็นวงกว้าง |
| จอมเวท | ยิงลูกไฟที่ระเบิดเมื่อถึงเป้าหมาย |

เลือก **10 รูปขบวน** ได้แยกสองทีม: สมดุล, แนวหน้ากว้าง, แนวลึก, หัวลูกศร, กำแพงโล่, จัตุรัสตั้งรับ, พระจันทร์เสี้ยว, โอบสองปีก, แนวเฉียง และกระจายตัว คำสั่งอัตโนมัติเลือกวิธีเคลื่อนที่ตามรูปขบวน หรือเปลี่ยนเป็นเดินหน้า พุ่งโจมตี ตั้งรับ โอบปีก และรักษาระยะเองได้

| การกระทำ | วิธีใช้ |
| --- | --- |
| วางทัพเอง | เลือกทีม ชนิดทหาร จำนวนและรูปขบวน แล้วแตะหรือลากบนสนามก่อนเริ่มรบ |
| เลื่อนกล้อง | เปิดโหมดเลื่อนกล้องแล้วลาก หรือใช้ลูกศร / W A S D |
| ซูม | หมุนล้อเมาส์ ใช้สองนิ้ว หรือปุ่มซูมเข้า–ออก |
| เริ่ม / พัก / เล่นต่อ | ปุ่มหลักหรือ Space เมื่อไม่ได้พิมพ์ในช่องกรอก |
| ซ่อน / คืนเมนู | H หรือปุ่มแสดงเมนู |
| เปลี่ยนภาพ | เลือกแนวจอ ความละเอียด พื้นสนาม และคุณภาพในหน้าตั้งค่า |

กล้องมีโหมดภาพยนตร์ มุมกว้าง และใกล้จุดปะทะ รองรับ **16:9, 9:16, 1:1 และ 4:5** โดยใช้ขนาด Canvas จริง การเปลี่ยนอัตราส่วนรักษากองทัพและความคืบหน้าของรอบเดิม ความเร็วเลือกได้ 0.5×, 1×, 2× และ 4×; เมื่อประมวลผลจำนวนมาก ความเร็วจริงขึ้นกับอุปกรณ์

ผลการแข่งขันรอกระสุนที่ยังลอยอยู่ตกถึงเป้าหมายก่อนตัดสิน จึงตายพร้อมกันและเสมอได้ หากทั้งสองกองทัพไม่ปะทะและไม่เข้าใกล้กันต่อเนื่อง เกมจะจบด้วยสถานะเสมอ

## ใช้ใน SimVerse Studio

`simverse.game.json` ที่ root ระบุ source แบบ directory ไปยัง `game/index.html`:

```json
{
  "schemaVersion": 1,
  "enabled": true,
  "title": "Mass Battle",
  "version": "2.6.0",
  "source": { "type": "directory", "root": "game", "entry": "index.html" }
}
```

1. เปิด **GitHub Game Library** ใน Studio โดยบัญชีที่ให้แอปเข้าถึง repository นี้ได้
2. กด **Refresh / รีเฟรช** แล้วเลือก **Mass Battle → Play / เล่น**
3. ใช้แผง Scene ของ Studio จัดจำนวนทหาร รูปขบวน คำสั่งรบ ฉาก กล้อง ภาพ และฉากเปิด–จบ เกมซ่อนแผงภายในหลัง Studio ยืนยัน Hosted Mode เท่านั้น
4. ก่อนบันทึกเสียง ให้แตะสนามหรือปุ่มเปิดเสียงสดภายในเกม แล้วตรวจสถานะเสียงของ Studio
5. เลือก **Current scene** เพื่อบันทึกฉากปัจจุบัน หรือ **Restart scene** เพื่อคืนทัพเดิมและเริ่มฉากเปิดพร้อมการบันทึก

Studio โหลดไฟล์จาก `game/` ที่พร้อมรันโดยตรง ไม่เรียก `npm install` หรือ build ให้ เกมใช้ **SDK v7 Hosted UI** และ **SDK v9 Audio Readiness**; เมื่อเปิดตรงโดยไม่มี SDK แผงภายในยังใช้งานได้

### พฤติกรรมระหว่างบันทึก

- `prepareRestart()` คืนกองทัพ ยกเลิกเสียงรอบเก่า เตรียมภาพแรก และหยุดเวลาไว้จนได้รับ `launch()`
- `launch()` ทำงาน synchronous และเริ่มฉากที่เตรียมไว้หรือเล่นต่อจากฉากเดิม ไม่รอการอนุญาตเสียง
- การยกเลิกหลังเตรียมฉากไม่ทำให้เกมเริ่มเองภายหลัง และการเล่นต่อไม่ย้อนฉากเปิดที่เดินไปแล้ว
- Canvas ที่ลงทะเบียนเป็น element เดิมตลอด การสลับ Hosted UI ไม่ reset เกมหรือสร้างระบบเสียงใหม่
- เกม HUD ที่เลือกแสดง อินโทร และผลลัพธ์วาดลง Canvas; เมนูและปุ่มเปิดเสียงอยู่ใน DOM จึงไม่ติดไปในวิดีโอ
- SDK ปัจจุบันไม่มี callback สำหรับ recording stop/cancel/pause/resume เกมจึงไม่ใช้ lock ที่ต้องรอ callback เหล่านี้ ปุ่มพักการอัดของ Studio กับปุ่มพักเกมมีหน้าที่ต่างกัน

## เสียงสนามรบ

สร้างเสียงด้วย Web Audio ตามเหตุการณ์จริง: ดาบและโล่ หอก เสียงกระแทกซอมบี้ ธนูและการตกกระทบ ลูกไฟและระเบิด เสียงยักษ์กระแทกพื้น รวมถึงลม เสียงรบระยะไกล ฝีเท้าเมื่อทหารเคลื่อนที่ แตรและกลองเริ่มรบ และทำนองผลการแข่งขัน เสียงมีตำแหน่งซ้าย–ขวาและความดังตามระยะกล้อง จำกัด voice พร้อมกันและรวมเหตุการณ์เพื่อไม่ให้ศึกใหญ่ดังล้น

ทุกเสียงผ่านมิกซ์เดียวที่มี compressor/limiter ไปยังลำโพงและ capture stream สำหรับบันทึก สร้าง `AudioContext` และ `MediaStreamAudioDestinationNode` ก่อนลงทะเบียน SDK และรักษา stream เดิมเมื่อ Restart เมื่อ live audio player เล่นได้จะปิดเส้นทางลำโพงตรงเพื่อไม่ให้เสียงซ้ำ และคืนเส้นทางสำรองเมื่อ player สะดุด

เกมตั้งใจเปิดเสียงเป็นค่าเริ่มต้น แต่เบราว์เซอร์อาจต้องการการแตะจริงภายในเกม ปุ่มเปิดเสียงสดอยู่นอกแผงที่ Hosted Mode ซ่อน การพักหรือเริ่มรอบใหม่ยกเลิกเสียงและตารางเล่นรอบก่อนโดยไม่ปิด context หรือหยุด capture tracks

## สิ่งที่แก้จากรุ่น 1.6

- แยก RNG ของการรบออกจากอนุภาคตกแต่ง การเพิ่มเอฟเฟกต์หรือ particle pool เต็มจึงไม่เปลี่ยนผู้ชนะของ Seed เดิม
- การยิงนำเป้าใช้ความเร็วจาก tick ที่ประมวลผลครบแล้ว ไม่ขึ้นกับว่าทหารตัวใดถูกอัปเดตก่อนในเฟรมเดียวกัน
- ตรวจธนูตามขนาดตัวทหาร และรอผลกระสุนที่ยังลอยอยู่ก่อนประกาศผู้ชนะ
- การตรวจเสมอคำนึงถึงความคืบหน้าของทัพ ไม่จบก่อนเวลาเมื่อทหารช้ากำลังเดินเข้าหาศัตรูจากระยะไกล
- ตรวจจำนวนทหาร ตำแหน่ง รูปขบวน และความจุของ pool ป้องกันข้อมูลผิดทำให้สถานะเสีย
- เอฟเฟกต์สุดท้ายค่อย ๆ จบระหว่างฉากสรุปได้โดยไม่เดินเวลาการรบต่อ
- ปรับเงา พื้นสนาม และอุปกรณ์ของทหาร ใช้สไปรต์ 16 ทิศทางแบบ cache และทำให้ลูกธนู/ลูกไฟเคลื่อนไหวต่อเนื่องระหว่าง simulation ticks
- หยุดกล้องอัตโนมัติเมื่อพักเกม ป้องกันภาพไหลขณะเปลี่ยนความละเอียด และให้กลับมาเล่นต่อได้แม้เหลือกระสุนสุดท้ายหลังทหารหมด
- แยกไฟล์ตามหน้าที่ เพิ่มเสียงสนามรบ และปรับ lifecycle ให้เข้ากับ SDK ปัจจุบัน

## พัฒนาและตรวจสอบ

ต้องมี Node.js สำหรับคำสั่งตรวจสอบและสร้างไฟล์เดียว การเล่นจาก `game/` ไม่ต้องติดตั้ง dependencies

```bash
npm install
npm test
npm run check
npm run build
npm run test:browser
```

`npm run test:browser` ใช้ Playwright; เครื่องที่ยังไม่มี browser binaries ให้ติดตั้งด้วย `npx playwright install chromium` ก่อน

| คำสั่ง | หน้าที่ |
| --- | --- |
| `npm test` | ชุดทดสอบ Node สำหรับ engine, audio และ integration |
| `npm run check` | ตรวจ syntax, manifest และไฟล์ที่หน้าเกมอ้างถึง |
| `npm run build` | รวมเกมเป็น `dist/Mass-Battle-SimVerse-v2.6.0.html` |
| `npm run test:browser` | ตรวจการเปิดเกมและพฤติกรรมใน Chromium ผ่าน Playwright |

โมเดลและท่าต้นแบบอยู่ใน `game/js/character-models.js` และ `game/js/character-motion.js` หลังแก้งานภาพให้รัน `npm run art` เพื่อสร้างสไปรต์ 16 ทิศทั้งสองทีมใน `game/art/` แล้วรัน `npm run build` เพื่อรวมเกมออฟไลน์

### หลักฐานตรวจสอบและข้อจำกัด

Engine regression ที่รันผ่านแล้วครอบคลุมผลรบเมื่อเพิ่มอนุภาค, Seed/Restart, การยิงนำเป้า, กระสุนสุดท้าย, ข้อมูลผิด, ขนาดการชน, การเข้าใกล้ก่อนเสมอ, การจบเอฟเฟกต์, sound-event budget และขีดจำกัด 10,000 นาย ได้จำลองการรบ 10,000 นายครบ 240 ticks พร้อมตรวจจำนวนผู้รอดตรงกับข้อมูลจริงและทุกตำแหน่ง/พลังชีวิตเป็นค่าที่ใช้ได้

ระบบเสียงผ่านชุดตรวจ lifecycle และได้บันทึกเสียงด้วย Web Audio/MediaRecorder จริงใน **headless Chromium** แล้วถอดรหัสตรวจ waveform: สัญญาณไม่เงียบระหว่างเล่น และเงียบหลัง Reset โดย capture stream เดิมยังใช้งานได้

ได้ทดสอบ bridge ของ SDK v9 ตัวจริงใน iframe ที่แยก origin ด้วย: Hosted UI, การเปลี่ยนสัดส่วน, เฟรมเตรียมที่หยุดนิ่ง, เล่นต่อ/เริ่มใหม่ และบันทึกด้วย MediaRecorder ได้ไฟล์วิดีโอที่ไม่ว่าง การทดสอบนี้ใช้ runtime ต้นฉบับจาก checkout ภายนอก ไม่คัดลอก source ของ Studio มาไว้ในเกม; รันซ้ำได้ด้วย `SIMVERSE_BRIDGE_FILE=/path/to/SimVerse/src/runtime/frame-bridge.js npm run test:host`

หลักฐานนี้ไม่ยืนยันเสียงออกลำโพงจริง เสียงในวิดีโอที่ส่งออกจาก Studio หรือ audio policy บน iOS/iPadOS/Android ต้องฟังและทดสอบบนอุปกรณ์จริงแยกกัน การมี audio track หรือ context อยู่ในสถานะ `running` ไม่ใช่หลักฐานว่าได้ยินเสียงแล้ว Repository นี้ไม่ได้หมายความว่าได้ deploy เว็บหรือเปลี่ยนแอป Studio ที่ใช้งานจริง

### โครงสร้างสำคัญ

| ไฟล์ | หน้าที่ |
| --- | --- |
| `game/index.html`, `game/style.css` | หน้าเกมและแผงควบคุมตามขนาดหน้าจอ |
| `game/js/engine.js` | ทหาร รูปขบวน เป้าหมาย การชน การยิง และผลการแข่งขัน |
| `game/js/renderer.js` | ทหาร เอฟเฟกต์ HUD อินโทรและผลลัพธ์ |
| `game/js/audio.js` | เสียงสังเคราะห์ การมิกซ์ capture และการกู้เสียง |
| `game/js/app.js` | การจัดทัพ กล้อง input และ game loop |
| `game/js/integration.js` | Scene Controls, Hosted UI และ recording lifecycle |
| `game/js/boot.js` | เริ่มต้นหน้าเกมหลังประกอบระบบครบ |
| `simverse.game.json` | จุดเข้าเกมสำหรับ GitHub Game Library |
| `tests/` | ชุดทดสอบการทำงานและ regression |

มาตรฐานอ้างอิง: [Game development](https://github.com/tanawutmalirum29-ux/SimVerse/blob/main/docs/GAME-DEVELOPMENT.md), [SDK](https://github.com/tanawutmalirum29-ux/SimVerse/blob/main/docs/SDK.md), [Hosted UI](https://github.com/tanawutmalirum29-ux/SimVerse/blob/main/docs/HOSTED-GAME-UI.md), [GitHub Game Library](https://github.com/tanawutmalirum29-ux/SimVerse/blob/main/docs/GITHUB-GAMES.md) และ [Ball Arena](https://github.com/tanawutmalirum29-ux/Ball-Arena) สำหรับรูปแบบการเดินสัญญาณเสียง บาง repository ต้องมีสิทธิ์เข้าถึงก่อนอ่านได้

## v2.1.0 · WebGL2 battlefield and cinematic 3D camera

- Optional **true 3D renderer**, built with offline WebGL2 shaders and instanced low-poly soldiers for all six types; shared deterministic 2D battle simulation, no changes to combat damage or movement.
- Switch **2D / 3D** without resetting the army, timer or SimVerse recording canvas. If WebGL2 is unavailable, the game stays in 2D.
- **Director**, orbit, overhead, side-view, ground-level, and individual soldier follow camera. Select a living soldier by tapping while the battle is running, or use the follow-next / blue / red controls.
- In 3D: drag to orbit, Shift+drag to pan, wheel/pinch to zoom; **V** toggles 2D/3D, **C** follows the next soldier. Choose placement mode from the editor before stamping troops in 3D.
- Perspective sky and atmospheric distance, directional lighting, colored uniforms, varied weapon meshes, projected terrain, soft ground shadows, shots and magic effects. Geometry detail and resolution are reduced under load.
- The WebGL scene is drawn into the existing 2D recording canvas. Intro/result, damage numbers, battle HUD, Hosted UI, and WebAudio remain on the original SimVerse interfaces.
- Runtime requires **WebGL2** for 3D only; 2D mode remains offline and supported on older devices. Dense battles may need automatic quality or lower recording resolution.


## v2.2.0 · Continuous auto camera and SimVerse camera controls

- Auto Camera is **one shared state** for 2D and 3D, default ON. Drag, pan and zoom temporarily inspect the scene; with Auto enabled, framing returns smoothly after about 1.85 seconds. Auto stays checked, even during pause, intro and battle result.
- **Director 3D** calculates the current battle phase from real unit bounds, projectile activity, last hit, survivorship and battle time. Opening uses a high establishing shot; troop approach favors wide flank/side views; ranged battle emphasizes projectiles; melee uses impact, side and low-level action; endgame adds hero follow and an aftermath-wide shot. Camera changes are eased and held in roughly eight-second beats rather than random hard cuts.
- Perspective field-of-view fit uses world bounding radius and real canvas aspect ratio; the camera moves farther back for portrait framing. Close-ups intentionally crop to the live battle hotspot. Controls can be changed while recording without restarting the simulation or replacing the SDK canvas.
- Scene SDK exposes a **first, clearly titled Camera group**, direct shot buttons, image dimension, follow-next/blue/red, a persistent Auto toggle and live camera status. On supported Studio versions, camera quick controls remain visible without entering the group.
- A manual camera preset remains available; switch off Auto for a freely held viewpoint. The same game works standalone and in Hosted UI, and 3D remains optional on devices without WebGL2.


## v2.3.0 — กล้องเดินสำรวจ / ผู้กำกับเลือกไฮไลต์จริง

- **เดินสำรวจ (Walk):** ตำแหน่งสายตาเคลื่อนที่ได้อย่างอิสระบนสนามรบ ไม่ล็อกศูนย์กลางสนามอีกต่อไป ใช้ WASD เดินหน้า/ถอยหลัง/เดินเฉียง, ลากเพื่อหันหน้า, ลูกศรเพื่อหันกล้อง และ Shift เพื่อเดินเร็ว
- **บินสำรวจ (Fly):** กล้องเคลื่อนที่แนวราบด้วย WASD และเปลี่ยนระดับด้วย Q/E; เมาส์และการลากจอหมุนมุมมองได้ รองรับการเดิน/บินในภาพแนวตั้งด้วย
- **ระบบสัมผัส:** แผงปุ่มทิศทางพร้อมหมุนซ้าย/ขวาและปรับระดับบินจะแสดงเฉพาะขณะเดิน/บินในหน้าเกมปกติ เป็น DOM overlay ไม่ถูกบันทึกลงวิดีโอ; เมื่อใช้ Studio Hosted UI ปุ่มคำสั่งเคลื่อนที่มีให้ในแผง Scene SDK
- **ผู้กำกับอัตโนมัติ:** วิเคราะห์การกระจุกตัวของแต่ละทีม, กองทัพที่มีชีวิต, การโจมตี/การยิง, เอฟเฟกต์ระเบิดและจุดปะทะ เพื่อเลือกจุดน่าสนใจที่อาจอยู่นอกกึ่งกลางแผนที่; ตำแหน่งจุดสนใจถูกกรองให้นุ่มนวลและจัดองค์ประกอบแบบ off-center / rule of thirds
- **จังหวะกล้อง:** คำนึงถึงเวลาที่เห็นภาพต่อเนื่องขั้นต่ำ (~5.5–7 วินาที), cooldown มุมที่ใช้ไปแล้ว, ความแรงของเหตุการณ์ และเวลาจริงที่ผ่านไป แทนการสลับมุมเป็นลูปตามเวลาจำลอง การเคลื่อนกล้องใช้การผ่อนความเร็วตามค่า dt จึงไม่กระโดดเฟรม
- **โหมดอิสระเป็นของจริง:** เมื่อเลือก Walk/Fly ระบบจะปิด Auto โดยเจตนาเพื่อคงมุมที่ผู้เล่นเลือก; กดกลับไปกล้องผู้กำกับหรือเปิด Auto อีกครั้งเพื่อกลับเข้าระบบอัตโนมัติ โดยไม่รีเซ็ตสงคราม
- **ตัวเลือกสองสถานะ:** สลับ 2D/3D โดยกดปุ่มเดียว ไม่ใช้เมนู select; Studio ยังใช้ Scene SDK selector เดิมในโปรโตคอล แต่ตัวเว็บ SimVerse จะแสดงตัวเลือกที่มีเพียงสองค่าเป็นปุ่มสลับ
- รองรับ 3D แบบ WebGL2 เท่านั้น หากไม่มีจะไม่หยุดการทำงานของเกม 2D; อุปกรณ์มือถือที่จำนวนทหารสูงอาจมี FPS ต่ำได้

### การทดสอบ Bridge กับ SimVerse Private Repository

CI สาธารณะของ Mass Battle ตรวจเกม, Browser และคำอธิบาย Scene SDK ในตัวเกม แต่ไม่มีสิทธิ์เข้าถึง SimVerse Repository ซึ่งเป็น Private และจะไม่ใช้ Credentials ข้ามโปรเจกต์โดยอัตโนมัติ หากมี SimVerse source ที่ได้รับอนุญาตอยู่ในเครื่องแล้ว สามารถรันทดสอบเชื่อมต่อจริงด้วย:

`SIMVERSE_BRIDGE_FILE=/absolute/path/to/SimVerse/src/runtime/frame-bridge.js npm run test:host`

ต้องติดตั้ง Playwright Chromium ผ่าน `npx playwright install chromium` ก่อน การทดสอบนี้เป็นทางเลือกและไม่ได้ถูกนับรวมในผล CI เริ่มต้น


## v2.3.1 · English-only recorded battlefield / Thai operator controls

**International audience:** All text painted to the exported/recorded battlefield Canvas is now **English**, including the portrait and landscape introduction, BLUE ARMY / RED ARMY unit rosters and tactics, live combat HUD (DEPLOYMENT, PAUSED, BATTLE), 2D victory overlay, outro/result screen (victory, survivors, losses, battle time) and the selected 3D soldier's team/class/HP label. English singular/plural unit names are maintained separately from the game engine's Thai unit names.

**Thai game controls are intentionally unchanged:** the army editor, presets, camera settings, instructions, toast notices and SimVerse Hosted Scene SDK labels remain in Thai for the operator. The implementation does not translate tactical data used by the simulation or change how commands are sent via SDK.

**Verification:** browser regression tests capture actual Canvas `fillText` output at 16:9, 9:16, 1:1 and 4:5, assert no Thai glyphs in intro/HUD/result, and verify Thai unit names and SDK camera labels remain available. The WebGL selected-soldier label uses the same English unit-name map as the 2D intro. Existing 3D, audio and recording interfaces stay intact.


## v2.4.0 — Story Battle: The Death Gate (first playable mission)

- เลือก **จัดทัพ → ฉากสำเร็จรูป → ศึกปิดประตูมรณะ · Story Battle** ในเกมหรือ SimVerse Scene controls
- ยักษ์ 1 ตัว อัศวิน 12 นาย จอมเวท 1 คน คุ้มกันการร่ายผนึก 3 วง; ซอมบี้ทยอยเกิดจากประตูสูงสุด 2,000 ตัวตามกฎที่กำหนดก่อนเริ่ม
- องครักษ์แบ่งตำแหน่งคุ้มกันและส่งคนใกล้ที่สุดเข้าสกัดภัยที่เข้าถึงจอมเวท; ซอมบี้บางตัววิ่งผ่านช่องด้านข้าง; เสาหินขวางการเคลื่อนที่จริง
- การร่ายหยุดเมื่อถูกโจมตีหรือออกนอกวง และวงที่สำเร็จแล้วไม่หาย จอมเวทล้มก่อนผนึกครบ = แพ้; ผนึกครบ = ชนะทันทีโดยไม่ลบศัตรูที่ยังรอด; จำกัดเวลา 120 วินาทีจำลอง
- เหตุการณ์สำคัญจาก simulation tick ส่งให้กล้องอัตโนมัติทั้ง 2D/3D; ฉากเปิดและสรุปผลภาษาอังกฤษ ส่วนตัวเลือกฉากเป็นภาษาไทย
- Restart/Recording Prepare สร้างภารกิจจาก Seed เดิม; เลือกฉากปกติหรือสร้างกองทัพใหม่เพื่อออกจาก Story Battle
- ระยะต้น: ฉาก 3D ใช้ภาพสิ่งก่อสร้างแบบ lightweight projected scenery ยังไม่ใช่โมเดล 3D เต็มรูปแบบพร้อม depth occlusion; AI วิ่งอ้อมใช้ช่องทางเฉพาะฉาก ไม่ใช่ navmesh ทั่วไป; ยังไม่มีระบบจำลองล่วงหน้าสำหรับกำกับกล้อง, เกราะแตกแบบโมเดล, ชุดท่าใหม่ หรือเครื่องมือทดสอบ 100 Seed
- ค่า 2,000 ตัวและ 12 วินาทีต่อวงเป็นค่าเริ่มต้นสำหรับปรับสมดุล ไม่ใช่ผลการพิสูจน์ว่าชนะ/แพ้ในสัดส่วนที่ต้องการ

## v2.5.1 — Portrait cinematic opening camera

- กล้องผู้กำกับ 3D แนวตั้งลดมุมก้มจาก 69.3° เหลือ 61.3° และปรับระยะเข้าหากองทัพได้สูงสุด 20% จากเดิม โดยตรวจขอบเขตกองทัพใน frustum จริงรวมความสูงและพื้นที่เผื่ออาวุธ
- เปิด 3D ในฉากจัดทัพแนวตั้งด้วยเฟรมใหม่ทันที; ภาพแนวนอน/สี่เหลี่ยม มุมบนแบบเลือกเอง มุมต่อสู้ระยะใกล้ และกล้องภารกิจ Death Gate คงพฤติกรรมเดิม
- เพิ่มการทดสอบขอบเฟรมหลายรูปขบวนและการฉายตำแหน่งทหาร 100 ต่อ 100 ใน WebGL จริง

## v2.6.0 — Live army setup and simple manual placement

- แก้จำนวนทหารหรือรูปขบวนใน SimVerse แล้วจัดทั้งสองกองทัพใหม่ทันที ไม่ต้องกดสร้าง; หน้าเกมปกติใช้การหน่วง 160 ms ระหว่างพิมพ์และใช้ค่าทันทีเมื่อยืนยัน
- ช่องจำนวนรองรับ 0 และสนามฝ่ายเดียว/ว่างได้ แต่เริ่มรบต้องมีทั้งสองฝ่าย; จำกัดทหารรวม 10,000 ตัว และไม่อนุญาตแก้จำนวนหรือรูปขบวนระหว่างการรบหรือภารกิจเนื้อเรื่อง
- วางเอง: เลือกทีม ตัวละคร จำนวนเต็มที่ต้องการ แล้วแตะสนามหนึ่งครั้งต่อกลุ่ม; ลากเลื่อนกล้อง สองนิ้วซูม; รูปขบวนเป็นตัวเลือกเพิ่มเติมและย้อนการวางล่าสุดได้โดยไม่ลบกองทัพอัตโนมัติ
- การจัดทัพอัตโนมัติใหม่จัดตำแหน่งทั้งสองฝ่ายและแทนตำแหน่งที่วางเอง; การเปลี่ยนแนวภาพไม่จัดทัพใหม่
