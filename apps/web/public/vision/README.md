# Camera models

Used by `/check`. They run in the browser, on the person's phone.

- `blaze_face_short_range.tflite` and `hand_landmarker.task`: Google MediaPipe models, Apache 2.0,
  from `https://storage.googleapis.com/mediapipe-models/`.
- `lib/`: copied from npm packages by `scripts/vision-files.mjs` before each build. Not in git.

`@mediapipe/tasks-vision` is held at 0.10.32. Version 1.0.0 and 1.5.0 were found to carry code that
sends usage logs to Google. Look for `odml.pa.googleapis.com` in the bundle before moving to another.
