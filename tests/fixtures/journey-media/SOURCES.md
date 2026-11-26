# Media regression fixtures

These files are used only by isolated tests. They are never inserted into a user's account or shown as personal memories in the shipped product.

- `video.mp4.bin` and `video.webm.bin`: MDN flower sample, obtained from the MDN interactive examples CC0 media directory: https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4 and https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.webm . Source repository and CC0-1.0 license: https://github.com/mdn/interactive-examples . Downloaded 2026-11-05. File bytes are unmodified; `.bin` prevents accidental deployment as a public media resource.
- `audio.mp4.bin` and `audio.webm.bin`: generated locally with Chrome MediaRecorder from a quiet Web Audio oscillator. No microphone, person or private recording is used.
- WAV test data is generated from explicit PCM samples in the test code. Existing JPEG/PNG/WebP assets are read from the original project and retain their original attribution.

The initial headless canvas video attempt produced incomplete containers. Those files were not accepted as successful samples; the real MDN videos above replaced them before parser acceptance.
