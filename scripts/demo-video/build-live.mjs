import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const LIVE = path.join(ROOT, 'demo/live');
const CLIPS = path.join(LIVE, 'clips');
const WORK = path.join(LIVE, 'work');
const OUT = path.join(ROOT, 'demo/holdly-demo-live.mp4');
const AUDIO = path.join(ROOT, 'demo/audio');
const FFMPEG = path.join(ROOT, 'tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe');
const FFPROBE = path.join(ROOT, 'tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffprobe.exe');

fs.mkdirSync(WORK, { recursive: true });

const run = (args) =>
  execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

function duration(file) {
  const out = execFileSync(
    FFPROBE,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nk=1:nw=1', file],
    { encoding: 'utf8' },
  );
  return Number(out.trim());
}

function normalize(input, output, seconds = null) {
  const args = ['-i', input];
  if (seconds !== null) args.push('-t', String(seconds));
  args.push(
    '-vf',
    'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x0B0F0C,fps=30,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-an',
    output,
  );
  run(args);
}

const order = [
  '01-intro',
  '02-signup',
  '03-create-hold',
  '04-pay',
  '05-bond-deliver',
  '06-approve',
  '07-receipt',
  '08-terminal',
];

const normalized = [];
for (const name of order) {
  const input =
    name === '08-terminal'
      ? path.join(CLIPS, '08-terminal.mp4')
      : path.join(CLIPS, name, name + '.mp4');
  if (!fs.existsSync(input)) throw new Error('missing clip ' + input);
  const output = path.join(WORK, name + '.mp4');
  normalize(input, output);
  normalized.push(output);
  console.log('normalized', name, duration(output).toFixed(1) + 's');
}

// end card
const endcard = path.join(WORK, 'endcard.mp4');
run([
  '-loop', '1',
  '-i', path.join(ROOT, 'demo/endcard.png'),
  '-t', '8',
  '-vf', 'scale=1920:1080,format=yuv420p',
  '-r', '30',
  '-c:v', 'libx264',
  '-preset', 'veryfast',
  '-crf', '20',
  endcard,
]);
normalized.push(endcard);

const list = path.join(WORK, 'list.txt');
fs.writeFileSync(list, normalized.map((file) => `file '${file.replace(/\\/g, '/')}'`).join('\n'));
const raw = path.join(WORK, 'raw.mp4');
run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', raw]);

const voiceList = path.join(WORK, 'voice-list.txt');
const narration = JSON.parse(fs.readFileSync(path.join(ROOT, 'demo/narration.json'), 'utf8'));
fs.writeFileSync(
  voiceList,
  narration
    .map((item) => `file '${path.join(AUDIO, item.id + '.wav').replace(/\\/g, '/')}'`)
    .join('\n'),
);
const voice = path.join(WORK, 'voice.wav');
run(['-f', 'concat', '-safe', '0', '-i', voiceList, '-c', 'copy', voice]);

const rawSeconds = duration(raw);
const voiceSeconds = duration(voice);
const desired = 180;
const target = rawSeconds < voiceSeconds + 2 ? voiceSeconds + 3 : desired;
console.log('raw', rawSeconds.toFixed(1), 'voice', voiceSeconds.toFixed(1), 'target', target.toFixed(1));

const factor = target / rawSeconds;
const paced = path.join(WORK, 'paced.mp4');
if (factor >= 0.7 && factor <= 1.35) {
  run([
    '-i', raw,
    '-vf', `setpts=${factor.toFixed(4)}*PTS`,
    '-t', target.toFixed(3),
    '-r', '30',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '21',
    paced,
  ]);
} else if (factor < 0.7) {
  run(['-i', raw, '-t', target.toFixed(3), '-c', 'copy', paced]);
} else {
  run([
    '-i', raw,
    '-vf', `tpad=stop_mode=clone:stop_duration=${(target - rawSeconds).toFixed(2)}`,
    '-t', target.toFixed(3),
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '21',
    paced,
  ]);
}

run([
  '-i', paced,
  '-i', voice,
  '-c:v', 'copy',
  '-c:a', 'aac',
  '-b:a', '160k',
  '-af', 'apad',
  '-shortest',
  '-movflags', '+faststart',
  OUT,
]);

console.log('wrote', OUT, duration(OUT).toFixed(1) + 's');
