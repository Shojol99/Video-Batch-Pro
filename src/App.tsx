import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Upload, 
  Settings, 
  Play, 
  Download, 
  Trash2, 
  CheckCircle2, 
  Loader2, 
  Video, 
  Image as ImageIcon,
  ChevronRight,
  Plus,
  AlertCircle
} from 'lucide-react';
import { dbService, VideoFile, ProcessedBatch } from './lib/db';
import { processVideosInBatch } from './lib/ffmpeg';

export default function App() {
  const [videos, setVideos] = useState<VideoFile[]>([]);
  const [branding, setBranding] = useState<{ header?: Blob; footer?: Blob }>({});
  const [outputs, setOutputs] = useState<ProcessedBatch[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentProgress, setCurrentProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [shuffleMode, setShuffleMode] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [savedVideos, savedOutputs, header, footer] = await Promise.all([
      dbService.getVideos(),
      dbService.getOutputs(),
      dbService.getBranding('header'),
      dbService.getBranding('footer')
    ]);
    setVideos(savedVideos);
    setOutputs(savedOutputs);
    setBranding({ header: header?.blob, footer: footer?.blob });
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    for (const file of Array.from(files) as File[]) {
      const video: VideoFile = {
        id: crypto.randomUUID(),
        name: file.name,
        blob: file,
        size: file.size,
        type: file.type,
        timestamp: Date.now(),
      };
      await dbService.saveVideo(video);
    }
    loadData();
  };

  const handleBrandingUpload = async (key: 'header' | 'footer', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await dbService.saveBranding(key, file, file.type);
    loadData();
  };

  const startProcessing = async () => {
    if (videos.length === 0) return;
    setIsProcessing(true);
    setLogs(['Initializing FFmpeg Core...']);
    setCurrentProgress(0);

    const videoBlobs = [...videos];
    if (shuffleMode) {
      videoBlobs.sort(() => Math.random() - 0.5);
    }

    const batches: VideoFile[][] = [];
    for (let i = 0; i < videoBlobs.length; i += 10) {
      batches.push(videoBlobs.slice(i, i + 10));
    }

    try {
      for (let i = 0; i < batches.length; i++) {
        setLogs(prev => [...prev, `BATCH_START: ${i + 1}/${batches.length}`]);
        const currentBatch = batches[i];
        const batchBlobs = currentBatch.map(v => v.blob);
        
        const outputBlob = await processVideosInBatch(
          batchBlobs,
          branding.header,
          branding.footer,
          (prog) => setCurrentProgress(Math.round(prog * 100)),
          (msg) => {
            if (msg.includes('frame=') || msg.includes('bitrate=')) {
                setLogs(prev => [...prev.slice(0, -1), msg]);
                return;
            }
            setLogs(prev => [...prev, msg]);
          }
        );

        const newOutput: ProcessedBatch = {
          id: crypto.randomUUID(),
          name: `BATCH_OUT_${String(i + 1).padStart(2, '0')}.mp4`,
          blob: outputBlob,
          timestamp: Date.now(),
          videoIds: currentBatch.map(v => v.id)
        };

        await dbService.saveOutput(newOutput);

        // AUTO-DELETE SOURCE VIDEOS AFTER SUCCESSFUL EXPORT
        setLogs(prev => [...prev, `CLEANUP: Removing source files for Batch ${i+1}...`]);
        for (const video of currentBatch) {
          await dbService.deleteVideo(video.id);
        }
        
        // Refresh local UI state immediately
        const remaining = await dbService.getVideos();
        setVideos(remaining);
        
        setLogs(prev => [...prev, `BATCH_SUCCESS: ${newOutput.name}`]);
      }
      setLogs(prev => [...prev, `SYSTEM_READY: ALL_BATCHES_COMPLETE`]);
      loadData();
    } catch (error) {
      console.error(error);
      setLogs(prev => [...prev, `FATAL_ERROR: ${error instanceof Error ? error.message : 'Unknown instruction fault'}`]);
    } finally {
      setIsProcessing(false);
    }
  };

  const deleteVideo = async (id: string) => {
    await dbService.deleteVideo(id);
    loadData();
  };

  const deleteOutput = async (id: string) => {
    await dbService.deleteOutput(id);
    loadData();
  };

  return (
    <div className="h-screen bg-page-bg text-white font-sans flex flex-col overflow-hidden border-8 border-[#1A1A1A]">
      {/* Header */}
      <header className="h-24 border-b border-white/10 flex items-center justify-between px-8 bg-[#0F0F0F] shrink-0">
        <div className="flex flex-col">
          <h1 className="text-5xl font-black tracking-tighter leading-none italic uppercase">
            VB-X<span className="text-accent">.PROC</span>
          </h1>
          <p className="text-[10px] uppercase tracking-[0.3em] font-bold text-white/40">
            Client-Side Batch Video Engine
          </p>
        </div>
        <div className="flex gap-6 items-center">
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-white/40 font-bold uppercase tracking-widest">Service Worker</span>
            <span className="flex items-center gap-2 text-accent font-mono text-xs uppercase font-bold">
              <span className="w-2 h-2 rounded-full bg-accent"></span> Offline_Active
            </span>
          </div>
          <div className="h-12 w-[1px] bg-white/10"></div>
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-white/40 font-bold uppercase tracking-widest">Local Memory</span>
            <span className="font-mono text-xs text-white/80">IndexedDB System</span>
          </div>
        </div>
      </header>

      <main className="flex flex-1 overflow-hidden">
        {/* Left Sidebar: Branding & Settings */}
        <aside className="w-72 border-r border-white/10 p-8 flex flex-col gap-10 bg-panel-bg shrink-0">
          <div>
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-accent mb-6">01. Branding assets</h2>
            <div className="space-y-6">
              <div className="group relative transition-all">
                <span className="text-[10px] uppercase font-black text-white/40 block mb-2 tracking-widest">Header Overlay</span>
                <div className="aspect-video border border-dashed border-white/20 rounded-sm flex flex-col items-center justify-center bg-white/5 hover:bg-white/10 hover:border-accent group-transition cursor-pointer relative overflow-hidden">
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={(e) => handleBrandingUpload('header', e)}
                    className="absolute inset-0 opacity-0 cursor-pointer z-10" 
                  />
                  {branding.header ? (
                    <img src={URL.createObjectURL(branding.header)} className="w-full h-full object-contain p-2" />
                  ) : (
                    <>
                        <ImageIcon className="w-5 h-5 text-white/20 mb-1" />
                        <span className="text-[9px] font-bold text-white/40 uppercase">Click to add</span>
                    </>
                  )}
                </div>
              </div>
              <div className="group relative">
                <span className="text-[10px] uppercase font-black text-white/40 block mb-2 tracking-widest">Footer Banner</span>
                <div className="aspect-video border border-dashed border-white/20 rounded-sm flex flex-col items-center justify-center bg-white/5 hover:bg-white/10 hover:border-accent cursor-pointer relative overflow-hidden">
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={(e) => handleBrandingUpload('footer', e)}
                    className="absolute inset-0 opacity-0 cursor-pointer z-10" 
                  />
                  {branding.footer ? (
                    <img src={URL.createObjectURL(branding.footer)} className="w-full h-full object-contain p-2" />
                  ) : (
                    <>
                        <ImageIcon className="w-5 h-5 text-white/20 mb-1" />
                        <span className="text-[9px] font-bold text-white/40 uppercase">Click to add</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-accent mb-6">02. Sequence logic</h2>
            <div className="space-y-3">
              <div 
                onClick={() => setShuffleMode(!shuffleMode)}
                className="flex justify-between items-center text-[10px] p-4 bg-white/5 rounded border border-white/5 cursor-pointer hover:bg-white/10"
              >
                <span className="font-black uppercase tracking-widest">Shuffle Order</span>
                <div className={`w-8 h-4 rounded-full relative transition-colors ${shuffleMode ? 'bg-accent' : 'bg-white/20'}`}>
                  <motion.div 
                    animate={{ x: shuffleMode ? 18 : 2 }}
                    className="absolute top-1 w-2 h-2 bg-black rounded-full"
                  />
                </div>
              </div>
              <div className="flex justify-between items-center text-[10px] p-4 bg-white/5 rounded border border-white/5 opacity-50">
                <span className="font-black uppercase tracking-widest">Fast Merge</span>
                <div className="w-8 h-4 bg-accent rounded-full relative">
                  <div className="absolute right-1 top-1 w-2 h-2 bg-black rounded-full"></div>
                </div>
              </div>
            </div>
          </div>
          
          <div className="mt-auto">
             <button 
                onClick={() => dbService.clearVideos().then(loadData)}
                className="w-full py-4 text-[10px] font-black uppercase tracking-[0.3em] text-red-500 border border-red-500/20 hover:bg-red-500/10 transition-colors"
                >
                Wipe source queue
            </button>
          </div>
        </aside>

        {/* Center: Main Queue & Processing */}
        <section className="flex-1 flex flex-col p-8 bg-page-bg overflow-hidden">
          <div className="flex justify-between items-end mb-8">
            <div className="flex flex-col">
              <h2 className="text-xs font-black uppercase tracking-[0.2em] text-accent mb-2">03. Source queue</h2>
              <p className="text-5xl font-black uppercase tracking-tighter italic">{videos.length} Files loaded</p>
            </div>
            <div className="relative">
                <input 
                    type="file" 
                    multiple 
                    accept="video/mp4" 
                    onChange={handleVideoUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer z-10"
                />
                <button className="bg-white text-black px-8 py-3 font-black text-sm uppercase tracking-widest hover:bg-accent transition-colors shadow-2xl shadow-white/5">
                    Upload source
                </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar mb-8 pr-2">
            {videos.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center opacity-10">
                    <Video className="w-24 h-24 mb-4" />
                    <p className="font-black italic uppercase text-2xl">Buffer empty</p>
                </div>
            ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 content-start">
                    {videos.map((v, i) => (
                        <div key={v.id} className="bg-white/5 border border-white/10 p-3 rounded-sm group relative overflow-hidden">
                            <div className="h-24 bg-black/40 rounded-sm mb-3 flex items-center justify-center overflow-hidden">
                                <Video className="w-6 h-6 text-white/10 group-hover:text-accent transition-colors" />
                            </div>
                            <div className="flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                    <p className="text-[10px] font-black truncate uppercase tracking-tight">{v.name}</p>
                                    <p className="text-[9px] text-white/40 font-mono italic">{(v.size / 1024 / 1024).toFixed(2)} MB</p>
                                </div>
                                <button onClick={() => deleteVideo(v.id)} className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-500 transition-all">
                                    <Trash2 className="w-3 h-3" />
                                </button>
                            </div>
                            <div className="absolute top-2 left-2 text-[8px] font-black text-white/20">#{String(i + 1).padStart(3, '0')}</div>
                        </div>
                    ))}
                </div>
            )}
          </div>

          <div className={`shrink-0 transition-all duration-500 overflow-hidden ${videos.length > 0 ? 'h-32' : 'h-0'}`}>
            <div className="bg-accent text-black h-full p-6 flex items-center justify-between rounded-sm shadow-2xl shadow-accent/20">
                <div className="flex flex-col">
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] opacity-60">Engine workload</span>
                    <span className="text-3xl font-black italic uppercase leading-none">
                        {isProcessing ? `Processing batch ( ${currentProgress}% )` : 'Ready for initiation'}
                    </span>
                </div>
                <div className="flex-1 mx-12 h-6 bg-black/10 rounded-sm overflow-hidden relative border border-black/5 p-1">
                    <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: isProcessing ? `${currentProgress}%` : '0%' }}
                        className="h-full bg-black rounded-[1px]"
                    />
                </div>
                <button 
                    disabled={isProcessing || videos.length === 0}
                    onClick={startProcessing}
                    className="bg-black text-white px-10 py-4 font-black text-sm uppercase tracking-[0.2em] shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-30 disabled:grayscale"
                >
                    {isProcessing ? 'Working...' : 'Start Engine'}
                </button>
            </div>
          </div>
        </section>

        {/* Right Sidebar: Exported Results & Logs */}
        <aside className="w-80 border-l border-white/10 bg-panel-bg p-8 flex flex-col overflow-hidden shrink-0">
          <h2 className="text-xs font-black uppercase tracking-[0.2em] text-accent mb-6">04. Exported Batches</h2>
          <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-2">
            {outputs.length === 0 ? (
                <div className="p-8 border border-white/5 bg-white/2 rounded-sm text-center">
                    <p className="text-[10px] font-black uppercase text-white/20 tracking-widest italic">Waiting for compiler...</p>
                </div>
            ) : (
                outputs.map((out) => (
                    <motion.div 
                        key={out.id}
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="bg-white/5 border border-white/10 p-5 rounded-sm hover:border-accent transition-colors group"
                    >
                        <div className="flex justify-between items-start mb-3">
                            <h3 className="text-xs font-black tracking-tight uppercase leading-none">{out.name}</h3>
                            <CheckCircle2 className="w-3 h-3 text-accent" />
                        </div>
                        <div className="flex justify-between items-center">
                            <p className="text-[10px] text-white/40 font-bold uppercase">
                                {(out.blob.size / 1024 / 1024).toFixed(1)}MB | Static_MP4
                            </p>
                            <div className="flex gap-3">
                                <a 
                                    href={URL.createObjectURL(out.blob)} 
                                    download={out.name}
                                    className="text-[10px] font-black uppercase tracking-widest border-b border-accent pb-0.5 hover:text-accent transition-colors"
                                >
                                    GET_FILE
                                </a>
                                <button onClick={() => deleteOutput(out.id)} className="text-white/20 hover:text-red-500 transition-colors">
                                    <Trash2 className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                    </motion.div>
                ))
            )}
          </div>

          <div className="mt-8 pt-8 border-t border-white/10">
            <div className="flex justify-between mb-2">
                <span className="text-[9px] uppercase font-black text-white/30 tracking-widest">Engine status</span>
                <span className="text-[9px] font-mono text-accent uppercase font-bold italic">Online</span>
            </div>
            <div className="flex justify-between mb-6">
                <span className="text-[9px] uppercase font-black text-white/30 tracking-widest">Threads</span>
                <span className="text-[9px] font-mono text-white/80 uppercase font-bold tracking-widest">x1.sequential</span>
            </div>
            <div className="p-4 bg-black border border-white/5 rounded-sm h-32 overflow-y-auto custom-scrollbar font-mono text-[9px] leading-relaxed text-white/40 whitespace-pre-wrap">
                {logs.length === 0 ? '> SYSTEM_READY\n> WAITING_FOR_INPUT' : logs.map((log, i) => (
                    <div key={i} className="mb-1">{`> ${log}`}</div>
                ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
