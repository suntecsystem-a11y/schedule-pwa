# 会議の背景のぼかしの部品

会議（meet.html）の「背景をぼかす」で使う。人と背景を分ける処理は、その PC のブラウザの中だけで行う（カメラの映像を外に送らない）。

- `vision_bundle.mjs`・`vision_wasm_internal.js`・`vision_wasm_internal.wasm`：Google MediaPipe Tasks Vision 1.4.0（npm `@mediapipe/tasks-vision`、Apache License 2.0。`LICENSE`・`NOTICE` を参照）
- `selfie_segmenter.tflite`：MediaPipe の Selfie Segmenter（float16、Apache License 2.0）

初めてぼかしを使うときだけ読み込む。差し替えるときは同じ版の js と wasm をそろえる。
