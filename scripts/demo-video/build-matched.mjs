import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const CLIPS = path.join(ROOT, 'demo/live/clips');
const WORK = path.join(ROOT, 'demo/live/matched');
const AUDIO = path.join(ROOT, 'demo/audio');
const OUT = path.join(ROOT, 'demo/holdly-demo.mp4');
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

const groups = [
  { name: '01-intro', clip: path.join(CLIPS, '00-intro-long'), audio: ['01-problem', '02-solution'] },
  { name: '02-signup', clip: path.join(CLIPS, '02-signup'), audio: ['03-signup', '04-dashboard'] },
  { name: '03-create', clip: path.join(CLIPS, '03-create-hold'), audio: ['05-create', '06-hold'] },
  { name: '04-pay', clip: path.join(CLIPS, '04-pay'), audio: ['07-pay', '08-paid'] },
  { name: '05-bond', clip: path.join(CLIPS, '05-bond-deliver'), audio: ['09-bond', '10-deliver', '11-delivered'] },
  { name: '06-approve', clip: path.join(CLIPS, '06-approve'), audio: ['12-approve', '13-download'] },
  { name: '07-receipt', clip: path.join(CLIPS, '07-receipt'), audio: ['14-receipt'] },
  { name: '08-terminal', kind: 'image', image: 'terminal-frame.png', audio: ['15-technical'] },
  { name: '09-endcard', kind: 'image', audio: ['16-differentiation', '17-closing'] },
];

function concatAudio(names, output) {
  const list = path.join(WORK, path.basename(output) + '.txt');
  fs.writeFileSync(
    list,
    names.map((name) => `file '${path.join(AUDIO, name + '.wav').replace(/\\/g, '/')}'`).join('\n'),
  );
  run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', output]);
}

function trimFrames(dir, output) {
  const source = path.join(dir, 'frames.txt');
  const lines = fs.readFileSync(source, 'utf8').split(/\r?\n/);
  const trimmed = [];
  for (let i = 0; i < lines.length; i += 2) {
    if (!lines[i]?.startsWith('file ')) continue;
    const raw = Number((lines[i + 1] || 'duration 0.1').replace('duration', '').trim());
    trimmed.push(lines[i]);
    trimmed.push('duration ' + Math.min(0.75, Math.max(0.05, raw)).toFixed(3));
  }
  const lastFile = trimmed[trimmed.length - 2];
  trimmed.push(lastFile, 'duration 0.3');
  const list = path.join(dir, 'frames-trimmed.txt');
  fs.writeFileSync(list, trimmed.join('\n'));
  run([
    '-f', 'concat', '-safe', '0',
    '-i', list,
    '-vf', 'fps=30,scale=1920:1080,format=yuv420p',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '20',
    output,
  ]);
}

// Fit a clip to an exact duration without freezing the picture.
// Shorter target: keep the tail (the payoff) and cut the head.
// Longer target: slow the clip down, capped at 1.3x by the caller.
function fitTo(input, target, output) {
  const seconds = duration(input);
  const args = [];
  if (target <= seconds) {
    args.push('-ss', (seconds - target).toFixed(3), '-i', input, '-t', target.toFixed(3));
  } else {
    const factor = target / seconds;
    args.push('-i', input, '-vf', `setpts=${factor.toFixed(4)}*PTS`, '-r', '30', '-t', target.toFixed(3));
  }
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-an', output);
  run(args);
}

const entries = [];
let total = 0;

for (const group of groups) {
  const audio = path.join(WORK, group.name + '.wav');
  concatAudio(group.audio, audio);
  const audioSeconds = duration(audio);

  // Pacing rule: never freeze the picture and never speed it up more than 2x.
  // A long freeze reads as "the video stopped", which is worse than a timelapse.
  // Frame-directory scenes are already hand-cut during capture, so they have no
  // fixed duration to clamp against.
  const isImage = group.kind === 'image';
  const isFrames = !isImage && fs.statSync(group.clip).isDirectory();
  const clipSeconds = !isImage && !isFrames ? duration(group.clip) : audioSeconds + 0.5;
  let target = audioSeconds + 0.5;
  if (!isImage && !isFrames) {
    target = Math.min(target, clipSeconds * 2);   // cap fast-forward at 2x
    target = Math.max(target, clipSeconds / 2);   // trim long clips to their last half
  }

  const padded = path.join(WORK, group.name + '-pad.m4a');
  run([
    '-i', audio,
    '-af', 'apad',
    '-t', target.toFixed(3),
    '-ar', '48000',
    '-c:a', 'aac',
    padded,
  ]);

  const video = path.join(WORK, group.name + '.mp4');
  if (group.kind === 'image') {
    run([
      '-loop', '1',
      '-i', path.join(ROOT, 'demo', group.image ?? 'endcard.png'),
      '-t', target.toFixed(3),
      '-vf', "zoompan=z='min(zoom+0.00035,1.06)':d=1:s=1920x1080:fps=30,format=yuv420p",
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '21',
      video,
    ]);
  } else {
    let clip = group.clip;
    if (isFrames) {
      clip = path.join(WORK, group.name + '-trim.mp4');
      trimFrames(group.clip, clip);
    }
    fitTo(clip, target, video);
  }
  total += target;

  entries.push({ video, audio: padded });
  console.log(group.name, 'audio', audioSeconds.toFixed(1) + 's', 'clip', clipSeconds.toFixed(1) + 's', 'target', target.toFixed(1) + 's');
}

const videoList = path.join(WORK, 'video-list.txt');
const audioList = path.join(WORK, 'audio-list.txt');
fs.writeFileSync(videoList, entries.map((entry) => `file '${entry.video.replace(/\\/g, '/')}'`).join('\n'));
fs.writeFileSync(audioList, entries.map((entry) => `file '${entry.audio.replace(/\\/g, '/')}'`).join('\n'));

const video = path.join(WORK, 'video.mp4');
const audio = path.join(WORK, 'audio.m4a');
run(['-f', 'concat', '-safe', '0', '-i', audioList, '-c', 'copy', audio]);

// The concat demuxer copies the segments' own timestamps, and those segments
// were stretched with setpts/tpad. The result is thousands of backwards PTS
// jumps, which makes players freeze or stop mid-file. Join the frames with the
// concat *filter* instead and encode one continuous 30 fps timeline.
const videoInputs = entries.flatMap((entry) => ['-i', entry.video]);
// Segments come from different encoders (screen capture, zoompan end card), so
// pixel format and SAR can differ. concat requires identical parameters, so
// normalise every input before joining.
const normalise = entries
  .map(
    (_, index) =>
      `[${index}:v]scale=1920:1080:force_original_aspect_ratio=decrease,` +
      `pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,fps=30[v${index}]`,
  )
  .join(';');
const join = `${entries.map((_, index) => `[v${index}]`).join('')}concat=n=${entries.length}:v=1:a=0[v]`;
run([
  ...videoInputs,
  '-filter_complex', `${normalise};${join}`,
  '-map', '[v]',
  '-c:v', 'libx264',
  '-preset', 'veryfast',
  '-crf', '21',
  video,
]);

run([
  '-i', video,
  '-i', audio,
  '-c:v', 'copy',
  '-c:a', 'aac',
  '-b:a', '160k',
  '-af', 'apad',
  '-shortest',
  '-movflags', '+faststart',
  OUT,
]);

console.log('wrote', OUT, duration(OUT).toFixed(1) + 's, planned', total.toFixed(1) + 's');
