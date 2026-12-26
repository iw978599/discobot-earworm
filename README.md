# Earworm

Hum a tune or beatbox a beat, and it becomes music you can change: https://iw978599.github.io/discobot-earworm/

- Hum a tune and a bass, and beatbox a beat: *b* for the kick, *k* for the snare, *ts* for the hat. Or open a recording, or try the examples.
- It works out the notes, the tempo and the key, however flat you were, and adds chords. The first part sets the speed and the others are made along to it, so wear headphones.
- Move notes by hand. Press a drum that was taken for the wrong one, and those that sound like it change too.
- Take away the loop as a WAV, or a [Discobot](https://iw978599.github.io/discobot/) project.

What you record never leaves your device, and is forgotten once it has been listened to.

It is best with a new syllable for each note (*la la la*). Two notes of the same pitch run together are heard as one, and an unusual rhythm can be counted at the wrong speed: Half and Double put that right. It has been tested on a machine's singing, not on many people's.

## Running it

Node 22 or later, and `git clone --recurse-submodules`: it uses Discobot's own code for its sounds, and Croon's voice for the examples and the tests.

```
npm ci
npm run dev
npm test
npm run test:browser
```

GPL-3.0. The typeface is Fredoka, under the SIL Open Font License.
