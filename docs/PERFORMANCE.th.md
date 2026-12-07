# การตรวจประสิทธิภาพจริง

- เปิดปุ่ม FPS เพื่อเก็บช่วงล่าสุดไม่เกิน 600 callback ในโหมด/ความละเอียด/คุณภาพเดียวกัน ปิดแล้วหยุดเก็บ ไม่แทรกใน Canvas หรือไฟล์วิดีโอ.
- Callback FPS วัดเวลาระหว่าง requestAnimationFrame ไม่เท่ากับภาพใหม่จริง; Canvas มี cache ที่อาจคืนภาพเดิม. CPU ms ไม่ใช่เวลาทำงาน GPU. p95, max และจำนวนช่วงเกิน 33.4/50 ms แสดงภาวะกระตุก.
- วัด simulation, camera, timeline, rendering, captions, frame copy, audio, capture, UI และ subphase ของ Canvas; เวลา parent และ child ซ้อนกัน ห้ามบวกทั้งหมด.
- JS heap ใช้เฉพาะเมื่อ browser รายงาน ไม่อ้างว่าเป็นหน่วยความจำทั้งหมดของ Safari/iPad หรือ GPU. canvasBytes คือขนาด RGBA หนึ่งพื้นผิว.
- จากหน้าแรก เลือก WebGL หรือ Canvas แล้วเริ่มทดสอบ 140 ฉาก ทั้ง 24 ตอน จุดเวลา 15/50/85% ต่อฉาก. รายงานแต่ละฉากและค่ารวม พร้อม backend, resolution, user agent, DPR. เปลี่ยนโหมดหรือซ่อนแท็บจะยกเลิก. การทดสอบไม่เปลี่ยนกองทัพหรือ bookmark. Export JSON เก็บในเครื่อง.
- Sweep วัดงานส่งภาพและช่วง callback ระหว่างการวาดจุดตัวอย่าง ไม่ใช่ sustained playback FPS; วัด sustained FPS ด้วยปุ่มสดขณะเล่น/บันทึกจริง.
- CI: npm ci, npx playwright install --with-deps chromium, npm run benchmark. BENCH_PROFILE=phone|tablet และ BENCH_BACKEND=webgl|canvas. CI matrix วัดทุกฉาก, 200/2,000/10,000 ทหาร 5 วินาทีหลัง warm-up 1 วินาที, ทั้ง 2D และ 3D ตาม backend. Headless Chromium/SwiftShader ไม่ใช่ GPU iPad จริง. ไม่ตั้ง FPS gate ข้าม hardware จนมี baseline; ยืนยันความครอบคลุมและพิกเซลเท่ากันในฉากเสี่ยง.
- Optimization: ข้ามกลุ่มสามเหลี่ยม static นอก frustum ด้วย bounding sphere แบบ conservative; ไม่ลด geometry หรือความละเอียด ไม่เปลี่ยนลำดับ triangle ที่เห็น. ใช้ผล film.step/seek ที่คำนวณแล้วแทนการสุ่มไทม์ไลน์อีกครั้ง. รายงาน comparison เทียบ renderer เดิม (ปิด coarse culling) กับใหม่; ค่า ms เป็นตัวอย่าง ไม่รับประกันความเร็วทุกฉาก.
- เสียง, recording และ UI มี timing ในโหมดสด; benchmark อัตโนมัติไม่ได้วัด GPU timer, audio quality, encoding latency, thermal throttling, battery draw, input-to-photon หรืออุปกรณ์ iPad จริง. ทดสอบบนเครื่องด้วยการเล่นและส่งออก JSON.

- Mobile browser smoke test: Chromium และ WebKit ตรวจแผง FPS, การซ่อนขณะ capture, การหยุด sweep และการคงข้อมูลกองทัพ. CI ยังไม่ใช่ Safari บน iPad จริง. เพิ่ม live playback 3 ตอนตัวแทนเพื่อวัดงาน audio/UI/copy/capture dispatch ขณะเล่น.
