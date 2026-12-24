# Changelog

## 0.3.7 — 2026-12-24

- Start hands-free recording with one short press when the hotkey is a combination or a regular key (`Ctrl+Space`, `F8`): it used to be cancelled after 420 ms. A lone modifier still needs two presses.
- Stop a held combination even when its modifier is released first.

## 0.3.6 — 2026-12-23

- Draw the volume wave in full height and centered on every recording: from the second one on it was squeezed to the top edge.
- Make the wave taller and lift quiet speech.

## 0.3.5 — 2026-12-23

- Open the microphone after the start sound, so the sound no longer stutters.
- Play a sound on cancel too.

## 0.3.4 — 2026-12-23

- Play a short sound when a recording starts and when it ends.
- Ask before deleting a recording longer than a minute.

## 0.3.3 — 2026-12-23

- Bring an interrupted recording back within 12 seconds instead of up to a minute.
- Request 32 kbit/s: phones record above the requested bitrate.

## 0.3.2 — 2026-12-23

- Save a running recording to browser storage every few seconds and bring it back after a reload or a crash.
- Record speech at 48 kbit/s, so over an hour fits into one BB request; a recording that reaches the limit finishes by itself.
- Keep every failed recording: the five-clip and 24 MiB caps are gone.

## [0.3.0](https://github.com/VKirill/bb-plugin-voice-input/releases/tag/v0.3.0) — 2026-12-21

- Recover failed dictation from its original composer: retry, download, or dismiss the recording.
- Queue Send during transcription on mobile and desktop. If the original draft, route, or selection changes, the transcript is not sent automatically.
- Keep a bounded set of failed recordings in browser memory without exposing raw provider errors.

Thanks to [@architawr](https://github.com/architawr) for [PR #18](https://github.com/VKirill/bb-plugin-voice-input/pull/18).
