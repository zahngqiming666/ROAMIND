# Media validation scope and sources

`server/journey-media-format.js` validates bounded container structures and checks the declared MIME against actual content. It checks JPEG frame/scan markers, PNG chunks and CRC, WebP RIFF/image payloads, MP4 handler/sample/data boxes, WebM EBML tracks/blocks, WAV alignment, MPEG/ADTS audio frames and Ogg page CRC/audio identification. Malformed lengths produce controlled 422 errors. Image dimensions are bounded to prevent absurd decoded surfaces.

This is **not a full codec decoder, transcoder or metadata scrubber**. Originals retain embedded metadata. Only metadata actually parsed is returned, with `validation: container-structure` and `metadata_policy: original-retained`. Client playback is separately exercised with real encoded files. A future share view must exclude originals when its privacy choices require hiding embedded or visible information, unless a real processing implementation is available.

Primary specifications checked during implementation:

- PNG: https://www.w3.org/TR/png-3/
- JPEG T.81: https://www.w3.org/Graphics/JPEG/itu-t81.pdf
- WebP RIFF: https://developers.google.com/speed/webp/docs/riff_container
- WebM tracks and elements: https://www.webmproject.org/docs/container/
- ISO BMFF: https://w3c.github.io/mse-byte-stream-format-isobmff/
- RIFF/WAV: https://learn.microsoft.com/en-us/windows/win32/xaudio2/resource-interchange-file-format--riff-
- Ogg framing: https://xiph.org/ogg/doc/framing.html

Fixture sources and license information are in `tests/fixtures/journey-media/SOURCES.md`. Format tests include complete files, truncated structures, MIME swaps, invalid CRC and oversized length fields; browser tests verify actual decoding and private access.
