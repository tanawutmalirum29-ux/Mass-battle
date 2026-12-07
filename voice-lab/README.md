# SimVerse Local Voice Lab (experimental)

Two real Thai neural engines, inference on the user's browser, not a remote TTS API. Run node scripts/prepare-voice-lab.mjs once to download the pinned runtime/model assets and export the authored screenplay. Serve voice-lab/ on your own HTTPS site (or localhost for testing). Do not use file://. Use node tests/voice-lab-browser.mjs to generate three actual WAV clips per model and a benchmark report, including the speakers reported by the model.

The model download is optional and is isolated from the 3D game. MakHam has one baked female speaker; Pizza exposes its actual speaker list. The lab loads one engine at a time and releases it when switching. Assign speakers per character in the cast list; these choices are stored in localStorage outside the game sandbox. Identical character aliases across episodes share a profile. Defaults are deterministic but are not guaranteed to match age/gender. Neither model is claimed to clone a voice or provide hundreds of inherently distinct voices.

For any episode, generate a .json voice pack and import it in the movie's Image and Sound panel. Exact cue keys reject packs built from edited scripts. Packs may be reimported without inference or network, and are held in memory until cleared/replaced. Audio uses the existing battleAudio.mix (speaker and video capture). On pause, seek, skip, episode switch and hidden-page events the voice is stopped. Long clips are accelerated to fit their authored line; the lab flags them. There is no lip-sync from model timestamps yet.

SimVerse's imported-game sandbox intentionally disallows external connections and does not currently permit WASM execution. Do not loosen that boundary. Host the lab as a separate trusted page on your own site, and import its pack into the existing game. The stand-alone game HTML remains fully offline, with no model bytes in the default download.

## ฉันยังไม่ตาย · คิวพากย์

เลือกเรื่องและตอนใน Voice Lab แล้วเลือก **ลองเสียงตามคิว** เพื่อดูคำกำกับและทดลองทีละประโยค หรือสร้างชุดเสียงทั้งตอนเพื่อนำเข้าเกม นามแฝงของแม่ในเทปและธีรวัฒน์ในคลิปยังใช้เสียงนักพากย์คนเดิม เกมลดความคมของเสียงหลักฐานให้ต่างจากบทพูดในห้อง ฝาแฝดเริ่มจากเสียงโมเดลเดียวกันแต่ได้คำกำกับ จังหวะและระดับเสียงต่างกัน สามารถเลือกนักพากย์คนละเสียงได้ คำกำกับไม่ได้รับประกันว่า AI จะเลียนอารมณ์ได้ทุกแบบ ควรฟังตัวอย่างก่อนบันทึกจริง

## Upstream and licenses

- MakHamTTS: https://github.com/wannaphong/MakHamTTS (Apache-2.0). Original G2P and ONNX binaries are not modified. The model is a single voice.
- Pizza TTS: https://huggingface.co/anchpop/pizza-tts (weights Apache-2.0), https://github.com/anchpop/lexide (browser build). Preserve frontend-notices.txt and check any runtime/distribution obligations before public release.
- ONNX Runtime Web: https://github.com/microsoft/onnxruntime (MIT).

This is an experimental integration; the model binaries are fetched by the explicit preparation script, not checked into the default game. CI tests verify non-silent PCM, duration and synthesis time, not pronunciation/naturalness or performance on actual phones. Test the sample WAVs by listening before choosing the production cast.

## Thai pronunciation

Screenplay cues contain the original `text` plus `speechText`, a separate synthesis input. Voice packs retain the original subtitle and exact timing key. The authored line now uses ล้อจมถึงแกนล้อ in both text and speechText; ศรัณย์ is submitted as สะรัน. Bare เพลา is deliberately unchanged. The separate lab and the SimVerse host both need to consume the audio-only field; reimport or regenerate old audio packs after a correction. Exact phoneme support and actual pronunciation still require listening tests.
