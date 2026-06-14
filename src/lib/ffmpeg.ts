import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL, fetchFile } from '@ffmpeg/util';

let ffmpeg: FFmpeg | null = null;

export const getFFmpeg = async (onLog?: (message: string) => void, onProgress?: (progress: number) => void) => {
  if (ffmpeg) return ffmpeg;

  ffmpeg = new FFmpeg();
  
  if (onLog) {
    ffmpeg.on('log', ({ message }) => onLog(message));
  }
  
  if (onProgress) {
    ffmpeg.on('progress', ({ progress }) => onProgress(progress));
  }

  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
  await ffmpeg.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });

  return ffmpeg;
};

export const processVideosInBatch = async (
  videos: Blob[],
  header?: Blob,
  footer?: Blob,
  onProgress?: (progress: number) => void,
  onLog?: (msg: string) => void
): Promise<Blob> => {
  const ff = await getFFmpeg(onLog, onProgress);
  
  // Clean workspace
  try {
    const files = await ff.listDir('.');
    for (const file of files) {
      if (file.name !== '.' && file.name !== '..') {
        await ff.deleteFile(file.name);
      }
    }
  } catch (e) {
    console.error('Error cleaning FFmpeg FS', e);
  }

  const inputs: string[] = [];
  
  // Load videos
  for (let i = 0; i < videos.length; i++) {
    const name = `input_${i}.mp4`;
    await ff.writeFile(name, await fetchFile(videos[i]));
    inputs.push(name);
  }

  // Load branding
  const filterInputs = [...inputs.flatMap(name => ['-i', name])];
  let overlayInputIdx = inputs.length;

  if (header) {
    await ff.writeFile('header.png', await fetchFile(header));
    filterInputs.push('-i', 'header.png');
  }
  if (footer) {
    await ff.writeFile('footer.png', await fetchFile(footer));
    filterInputs.push('-i', 'footer.png');
  }

  // Single-pass Filter Complex: Concatenate first, then overlay
  onLog?.('Initializing high-speed single-pass engine...');
  
  const concatVideo = inputs.map((_, i) => `[${i}:v]`).join('');
  const concatAudio = inputs.map((_, i) => `[${i}:a]`).join('');
  
  let filterComplex = `${concatVideo}concat=n=${inputs.length}:v=1:a=0[v_merged];`;
  filterComplex += `${concatAudio}concat=n=${inputs.length}:v=0:a=1[a_merged];`;

  let currentV = '[v_merged]';

  if (header) {
    filterComplex += `${currentV}[${overlayInputIdx}:v]overlay=0:0[v_h];`;
    currentV = '[v_h]';
    overlayInputIdx++;
  }

  if (footer) {
    filterComplex += `${currentV}[${overlayInputIdx}:v]overlay=0:H-h[v_f];`;
    currentV = '[v_f]';
  }

  if (filterComplex.endsWith(';')) filterComplex = filterComplex.slice(0, -1);

  await ff.exec([
    ...filterInputs,
    '-filter_complex', filterComplex,
    '-map', filterComplex.includes('v_f') ? '[v_f]' : (filterComplex.includes('v_h') ? '[v_h]' : '[v_merged]'),
    '-map', '[a_merged]',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '20', 
    '-c:a', 'aac',
    '-b:a', '192k',
    'output.mp4'
  ]);

  const data = await ff.readFile('output.mp4');
  return new Blob([data], { type: 'video/mp4' });
};
