import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const RAW = path.join(ROOT, 'demo/raw');
const AUDIO = path.join(ROOT, 'demo/audio');
const WORK = path.join(ROOT, 'demo/work');
const OUT = path.join(ROOT, 'demo/holdly-demo.mp4');
const SRT = path.join(ROOT, 'demo/holdly-demo.srt');
const FFMPEG = path.join(ROOT, 'tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe');
const FFPROBE = path.join(ROOT, 'tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffprobe.exe');

fs.mkdirSync(WORK, { recursive: true });
fs.mkdirSync(AUDIO, { recursive: true });

const run = (args) =>
  execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    stdio: 'inherit',
  });

function duration(file) {
  const out = execFileSync(
    FFPROBE,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nk=1:nw=1', file],
    { encoding: 'utf8' },
  );
  return Number(out.trim());
}

function tts(rate) {
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      path.join(ROOT, 'scripts/demo-video/tts.ps1'),
      '-Json',
      path.join(ROOT, 'demo/narration.json'),
      '-OutDir',
      AUDIO,
      '-Rate',
      String(rate),
    ],
    { stdio: 'inherit' },
  );
}

function srtTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  const r = String(ms % 1000).padStart(3, '0');
  return `${h}:${m}:${s},${r}`;
}

function wrap(text, width = 84) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width) {
      lines.push(line.trim());
      line = word;
    } else {
      line += ' ' + word;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines.slice(0, 3).join('\n');
}

function cuesFor(text, start, durationSeconds) {
  const sentences = text.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()) ?? [text];
  const total = sentences.reduce((sum, sentence) => sum + sentence.length, 0) || 1;
  let cursor = start;
  const cues = [];
  for (const sentence of sentences) {
    const share = durationSeconds * (sentence.length / total);
    cues.push({ start: cursor, end: cursor + share, text: wrap(sentence) });
    cursor += share;
  }
  return cues;
}

const narration = JSON.parse(fs.readFileSync(path.join(ROOT, 'demo/narration.json'), 'utf8'));
const missingAudio = narration.some(
  (item) => !fs.existsSync(path.join(AUDIO, item.id + '.wav')),
);

if (missingAudio) {
  console.log('generating voiceover at rate 0');
  tts(0);
}

let total = narration.reduce(
  (sum, item) => sum + duration(path.join(AUDIO, item.id + '.wav')),
  0,
);
console.log('voiceover seconds', total.toFixed(1));

if (total > 184) {
  console.log('voiceover too long, regenerating faster');
  tts(1);
  total = narration.reduce(
    (sum, item) => sum + duration(path.join(AUDIO, item.id + '.wav')),
    0,
  );
} else if (total < 168) {
  console.log('voiceover too short, regenerating slower');
  tts(-1);
  total = narration.reduce(
    (sum, item) => sum + duration(path.join(AUDIO, item.id + '.wav')),
    0,
  );
}
console.log('final voiceover seconds', total.toFixed(1));

const clips = [];
let cursor = 0;
const cues = [];

for (const item of narration) {
  const audio = path.join(AUDIO, item.id + '.wav');
  const audioSeconds = duration(audio);
  const hold = item.kind === 'endcard' ? 1.2 : 0.7;
  const seconds = audioSeconds + hold;
  const video = path.join(WORK, item.id + '.mp4');
  const audioOut = path.join(WORK, item.id + '.m4a');

  if (item.kind === 'terminal') {
    if (!fs.existsSync(path.join(RAW, 'terminal.mp4'))) {
      throw new Error('terminal.mp4 missing; build it from the terminal frames first');
    }
    run([
      '-stream_loop', '-1',
      '-i', path.join(RAW, 'terminal.mp4'),
      '-t', seconds.toFixed(3),
      '-vf', 'scale=1920:1080,format=yuv420p',
      '-r', '30',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '20',
      video,
    ]);
  } else {
    const image = path.join(RAW, item.kind === 'endcard' ? 'endcard.png' : item.image);
    if (!fs.existsSync(image)) throw new Error('missing image ' + image);
    run([
      '-loop', '1',
      '-i', image,
      '-t', seconds.toFixed(3),
      '-vf', 'scale=1920:1080,format=yuv420p',
      '-r', '30',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '20',
      video,
    ]);
  }

  run([
    '-i', audio,
    '-af', `apad=pad_dur=${hold}`,
    '-t', seconds.toFixed(3),
    '-ar', '48000',
    '-c:a', 'aac',
    audioOut,
  ]);

  clips.push({ video, audio: audioOut, seconds });
  cues.push(...cuesFor(item.text, cursor, audioSeconds + 0.2));
  cursor += seconds;
}

fs.writeFileSync(
  path.join(WORK, 'video-list.txt'),
  clips.map((clip) => `file '${clip.video.replace(/\\/g, '/')}'`).join('\n'),
);
fs.writeFileSync(
  path.join(WORK, 'audio-list.txt'),
  clips.map((clip) => `file '${clip.audio.replace(/\\/g, '/')}'`).join('\n'),
);

run([
  '-f', 'concat', '-safe', '0',
  '-i', path.join(WORK, 'video-list.txt'),
  '-c', 'copy',
  path.join(WORK, 'video.mp4'),
]);
run([
  '-f', 'concat', '-safe', '0',
  '-i', path.join(WORK, 'audio-list.txt'),
  '-c', 'copy',
  path.join(WORK, 'audio.m4a'),
]);

const srtBody = cues
  .map(
    (cue, index) =>
      `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}\n`,
  )
  .join('\n');
fs.writeFileSync(SRT, srtBody, 'utf8');

const subtitlePath = SRT.replace(/\\/g, '/').replace(/:/g, '\\:');
run([
  '-i', path.join(WORK, 'video.mp4'),
  '-i', path.join(WORK, 'audio.m4a'),
  '-vf',
  `subtitles='${subtitlePath}':force_style='FontName=Segoe UI,FontSize=24,PrimaryColour=&H00FFFFFF,OutlineColour=&H00101010,BackColour=&H99000000,BorderStyle=4,Outline=1,Shadow=0,MarginV=42,Alignment=2'`,
  '-c:v', 'libx264',
  '-preset', 'medium',
  '-crf', '21',
  '-c:a', 'aac',
  '-b:a', '160k',
  '-shortest',
  '-movflags', '+faststart',
  OUT,
]);

console.log('wrote', OUT, 'duration', duration(OUT).toFixed(1) + 's');

