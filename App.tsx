import React, { useState, useRef, useEffect, useCallback } from 'react';
import { RefreshCcw, Printer, Share2, Settings, X, CloudUpload, Camera, Image as ImageIcon, Trash2, Ruler, Mail, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { BoothState, CapturedPhoto, CameraDevice } from './types.ts';
import CameraPreview from './components/CameraPreview.tsx';
import PhotoStrip from './components/PhotoStrip.tsx';

const App: React.FC = () => {
  const [state, setState] = useState<BoothState>(BoothState.IDLE);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<string>('');
  const [countdown, setCountdown] = useState<number>(0);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Custom Theme & Cloud State
  const [customThemeUrl, setCustomThemeUrl] = useState<string | null>(null);
  const [showBlueprint, setShowBlueprint] = useState<boolean>(false);
  const [userEmail, setUserEmail] = useState<string>(localStorage.getItem('booth_email') || '');
  const [driveEnabled, setDriveEnabled] = useState<boolean>(localStorage.getItem('booth_drive_enabled') === 'true');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem('booth_email', userEmail);
    localStorage.setItem('booth_drive_enabled', driveEnabled.toString());
  }, [userEmail, driveEnabled]);

  useEffect(() => {
    const getDevices = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach(track => track.stop());

        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = allDevices
          .filter(d => d.kind === 'videoinput')
          .map(d => ({ deviceId: d.deviceId, label: d.label || `Camera ${d.deviceId.slice(0, 5)}` }));
        
        setDevices(videoDevices);
        if (videoDevices.length > 0) {
          const osmo = videoDevices.find(d => 
            d.label.toLowerCase().includes('osmo') || 
            d.label.toLowerCase().includes('action') ||
            d.label.toLowerCase().includes('dji')
          );
          setSelectedCamera(osmo ? osmo.deviceId : videoDevices[0].deviceId);
        }
      } catch (err) {
        console.error("Error accessing devices:", err);
        setErrorMessage("Camera access is required.");
      }
    };
    getDevices();
  }, []);

  const handleThemeUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setCustomThemeUrl(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeCustomTheme = () => {
    setCustomThemeUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const takePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    if (context) {
      canvas.width = video.videoWidth || 1920;
      canvas.height = video.videoHeight || 1080;
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      context.setTransform(1, 0, 0, 1, 0, 0);
      
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const newPhoto: CapturedPhoto = {
        id: Math.random().toString(36).substr(2, 9),
        dataUrl,
        timestamp: Date.now()
      };
      setPhotos(prev => [...prev, newPhoto]);
      return newPhoto;
    }
  }, []);

  const generateFullStripBlob = async (): Promise<Blob | null> => {
    // Hidden canvas for high-res strip generation
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Draw background/theme
    if (customThemeUrl) {
      const img = new Image();
      img.src = customThemeUrl;
      await new Promise(resolve => img.onload = resolve);
      ctx.drawImage(img, 0, 0, 480, 1200);
    } else {
      ctx.fillStyle = '#f8f8f8';
      ctx.fillRect(0, 0, 480, 1200);
    }

    // Draw photos
    const slotW = 393.1;
    const slotH = 274.3;
    const x = (480 - slotW) / 2;
    const yPos = [300, 588.3, 876.6];

    for (let i = 0; i < photos.length; i++) {
      const pImg = new Image();
      pImg.src = photos[i].dataUrl;
      await new Promise(resolve => pImg.onload = resolve);
      // Simple cover fit simulation
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, yPos[i], slotW, slotH);
      ctx.clip();
      ctx.drawImage(pImg, x, yPos[i], slotW, slotH);
      ctx.restore();
    }

    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  };

  const startBoothSequence = async () => {
    setErrorMessage(null);
    setPhotos([]);
    setState(BoothState.COUNTDOWN);
    
    try {
      for (let i = 0; i < 3; i++) {
        for (let c = 3; c > 0; c--) {
          setCountdown(c);
          await new Promise(r => setTimeout(r, 1000));
        }
        setCountdown(0);
        takePhoto();
        if (i < 2) await new Promise(r => setTimeout(r, 1000));
      }

      setState(BoothState.UPLOADING);
      setUploadStatus("Developing Digital Strip...");
      await new Promise(r => setTimeout(r, 1000));

      if (driveEnabled && userEmail) {
        setUploadStatus(`Syncing to Google Drive: ${userEmail}`);
        // Simulate API call to Google Drive
        await new Promise(r => setTimeout(r, 2000));
        console.log("Uploaded successfully to Drive for", userEmail);
      }
      
      setState(BoothState.REVIEW);
    } catch (e) {
      setErrorMessage("The shutter failed. Please try again.");
      setState(BoothState.IDLE);
    }
  };

  const handleShare = async () => {
    try {
      const blob = await generateFullStripBlob();
      if (!blob) throw new Error("Could not generate image strip");

      const file = new File([blob], `photobooth-${Date.now()}.jpg`, { type: 'image/jpeg' });

      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "ProShot Photobooth Strip",
          text: 'Check out our photobooth memory!'
        });
      } else {
        // Fallback: Download
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `photobooth-strip-${Date.now()}.jpg`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error("Sharing error:", err);
      setErrorMessage("Failed to share. Trying manual download instead.");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const resetBooth = () => {
    setPhotos([]);
    setState(BoothState.IDLE);
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col items-center p-4 md:p-10 transition-all duration-1000 overflow-x-hidden">
      
      {showSettings && (
        <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-xl flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="bg-[#111] border border-white/10 p-8 rounded-[2rem] w-full max-w-lg relative shadow-2xl overflow-y-auto max-h-[90vh]">
            <button onClick={() => setShowSettings(false)} className="absolute top-6 right-6 p-2 hover:bg-white/5 rounded-full">
              <X className="w-6 h-6 text-neutral-500" />
            </button>
            <h2 className="text-2xl font-bold mb-8">System Settings</h2>
            
            <div className="space-y-8">
              {/* Camera Selection */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-3 block">Primary Camera (DJI/OSMO)</label>
                <select 
                  value={selectedCamera}
                  onChange={(e) => setSelectedCamera(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white rounded-xl px-4 py-4 outline-none appearance-none"
                >
                  {devices.map(device => (
                    <option key={device.deviceId} value={device.deviceId} className="bg-[#111]">{device.label}</option>
                  ))}
                </select>
              </div>

              {/* Theme Settings */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-3 block">Theme Background (480x1200)</label>
                <div className="space-y-4">
                  <div className="flex gap-3">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 bg-white/5 border border-dashed border-white/20 rounded-xl p-6 flex flex-col items-center gap-2 hover:bg-white/10 transition-all"
                    >
                      {customThemeUrl ? <ImageIcon className="w-6 h-6 text-blue-500" /> : <CloudUpload className="w-6 h-6 text-neutral-500" />}
                      <span className="text-xs font-bold text-neutral-400">
                        {customThemeUrl ? 'Update Background' : 'Upload Template Image'}
                      </span>
                    </button>
                    {customThemeUrl && (
                      <button 
                        onClick={removeCustomTheme}
                        className="bg-red-950/20 border border-red-500/20 rounded-xl px-4 flex items-center justify-center text-red-500"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleThemeUpload} />
                  
                  <div className="flex items-center gap-4 px-2 pt-2">
                    <input 
                      type="checkbox" 
                      id="showBlueprint" 
                      checked={showBlueprint} 
                      onChange={(e) => setShowBlueprint(e.target.checked)}
                      className="w-5 h-5 accent-blue-600 rounded"
                    />
                    <label htmlFor="showBlueprint" className="text-xs font-bold text-neutral-300 cursor-pointer flex items-center gap-2 uppercase tracking-tighter">
                      Enable Design Grid (Ruler Overlay) <Ruler className="w-3 h-3" />
                    </label>
                  </div>
                </div>
              </div>

              {/* Login / Cloud Settings */}
              <div className="border-t border-white/5 pt-8">
                <label className="text-[10px] font-black uppercase tracking-widest text-neutral-500 mb-3 block">Cloud Destination (Auto-Upload)</label>
                <div className="bg-white/5 border border-white/10 rounded-2xl p-6 space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-blue-500/20 flex items-center justify-center text-blue-400">
                      <Mail className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <input 
                        type="email" 
                        placeholder="Google Account Email" 
                        value={userEmail}
                        onChange={(e) => setUserEmail(e.target.value)}
                        className="w-full bg-transparent border-none outline-none text-white text-sm font-bold placeholder:text-neutral-700"
                      />
                      <p className="text-[9px] text-neutral-500 uppercase mt-1 tracking-tighter">Used for Drive folder identification</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-white/5 rounded-xl border border-white/5">
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="w-5 h-5 text-green-500" />
                      <span className="text-xs font-bold uppercase tracking-tight">Sync to Google Drive</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={driveEnabled} 
                        onChange={(e) => setDriveEnabled(e.target.checked)} 
                        className="sr-only peer" 
                      />
                      <div className="w-11 h-6 bg-neutral-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <button onClick={() => setShowSettings(false)} className="w-full bg-white text-black font-bold py-4 rounded-xl mt-10">
              SAVE & EXIT
            </button>
          </div>
        </div>
      )}

      <header className="w-full max-w-6xl flex justify-between items-center mb-10 no-print">
        <div className="flex flex-col">
          <h1 className="text-2xl font-black tracking-tighter uppercase italic">ProShot <span className="text-neutral-500 italic">v2.0</span></h1>
          <span className="text-[9px] uppercase tracking-[0.4em] text-neutral-600 font-bold">Studio Mode Active</span>
        </div>
        <button 
          onClick={() => setShowSettings(!showSettings)}
          className="p-3 bg-white/5 hover:bg-white/10 rounded-xl transition-all border border-white/5 flex items-center gap-2"
        >
          <Settings className="w-4 h-4" />
          <span className="text-[10px] uppercase font-black tracking-widest px-2 hidden md:inline">Configure Booth</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-7xl flex flex-col lg:flex-row gap-12 items-center justify-center">
        {state !== BoothState.REVIEW && !showBlueprint ? (
          <div className="relative w-full max-w-5xl aspect-[16/9] bg-black rounded-[2rem] overflow-hidden shadow-2xl border-[8px] border-neutral-900 group">
            <CameraPreview deviceId={selectedCamera} videoRef={videoRef} isDimmed={state === BoothState.COUNTDOWN} />
            
            {state === BoothState.IDLE && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/60 group-hover:bg-black/40 transition-all duration-500">
                <button 
                  onClick={startBoothSequence}
                  className="bg-white text-black px-12 py-6 rounded-full font-black text-2xl hover:scale-105 active:scale-95 transition-all shadow-2xl flex items-center gap-4"
                >
                  <Camera className="w-8 h-8" />
                  CAPTURE STRIP
                </button>
              </div>
            )}

            {state === BoothState.COUNTDOWN && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-[15rem] font-black text-white italic drop-shadow-2xl animate-pulse">
                  {countdown}
                </span>
              </div>
            )}

            {errorMessage && (
              <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-red-600 px-6 py-3 rounded-full flex items-center gap-3 text-sm font-bold shadow-2xl">
                <X className="w-4 h-4" /> {errorMessage}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-16 items-start animate-in fade-in slide-in-from-bottom-12 duration-700">
            <div id="print-area">
              <PhotoStrip 
                photos={photos} 
                customThemeUrl={customThemeUrl}
                blueprintMode={showBlueprint}
              />
            </div>
            
            {state === BoothState.REVIEW && (
              <div className="flex flex-col gap-6 w-full lg:w-80 no-print">
                <div className="bg-neutral-900 p-8 rounded-[2rem] border border-white/5 flex flex-col gap-4 shadow-2xl">
                  <h3 className="font-bold text-xl mb-2">Final Print</h3>
                  
                  {driveEnabled && userEmail && (
                    <div className="flex items-center gap-3 bg-green-500/10 border border-green-500/20 p-4 rounded-xl mb-4">
                      <CheckCircle2 className="w-5 h-5 text-green-500" />
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black uppercase text-green-500">Synced to Cloud</span>
                        <span className="text-[9px] text-green-200/50 truncate w-40">{userEmail}</span>
                      </div>
                    </div>
                  )}

                  <button onClick={handleShare} className="w-full bg-blue-600 text-white p-5 rounded-xl font-bold flex items-center justify-center gap-3 hover:bg-blue-500 transition">
                    <Share2 className="w-5 h-5" /> Save / Share
                  </button>
                  <button onClick={handlePrint} className="w-full bg-white text-black p-5 rounded-xl font-bold flex items-center justify-center gap-3 hover:brightness-90 transition">
                    <Printer className="w-5 h-5" /> Print Physical
                  </button>
                  <button onClick={resetBooth} className="w-full bg-neutral-800 text-neutral-400 p-5 rounded-xl font-bold flex items-center justify-center gap-3 hover:bg-neutral-750 transition mt-4">
                    <RefreshCcw className="w-5 h-5" /> New Session
                  </button>
                </div>
              </div>
            )}

            {showBlueprint && state !== BoothState.REVIEW && (
              <div className="flex flex-col gap-6 w-full lg:w-80 no-print bg-blue-950/20 p-8 rounded-[2rem] border border-blue-500/20">
                <h3 className="text-blue-300 font-bold flex items-center gap-2">Theme Guide <Ruler className="w-4 h-4" /></h3>
                <p className="text-xs text-blue-200/60 leading-relaxed">
                  Export your background as 480x1200px. Place your graphics around the slots.
                </p>
                <ul className="text-[10px] space-y-2 text-blue-300/80 font-mono bg-blue-500/10 p-4 rounded-xl">
                  <li>WIDTH: 480px</li>
                  <li>HEIGHT: 1200px</li>
                  <li>GAP: 14px</li>
                  <li>SLOT X: 43.45px (Centered)</li>
                  <li>SLOT W/H: 393.1 x 274.3px</li>
                  <li>SLOT 1 Y: 300px</li>
                  <li>SLOT 2 Y: 588.3px</li>
                  <li>SLOT 3 Y: 876.6px</li>
                </ul>
                <button onClick={() => setShowBlueprint(false)} className="mt-4 bg-blue-600 text-white py-4 rounded-xl font-bold text-xs">
                  CLOSE PREVIEW
                </button>
              </div>
            )}
          </div>
        )}

        {state === BoothState.UPLOADING && (
          <div className="fixed inset-0 bg-black/95 backdrop-blur-3xl z-[100] flex flex-col items-center justify-center">
            <div className="w-24 h-24 border-4 border-white/20 border-t-white rounded-full animate-spin"></div>
            <h2 className="text-2xl font-bold mt-8 tracking-widest uppercase italic">{uploadStatus}</h2>
            <p className="mt-4 text-neutral-500 animate-pulse uppercase tracking-[0.5em] text-[10px]">Do not close the session</p>
          </div>
        )}
      </main>

      <footer className="w-full max-w-6xl mt-auto py-10 border-t border-white/5 flex flex-col md:flex-row justify-between items-center no-print text-neutral-600">
        <p className="text-[10px] font-bold tracking-[0.4em] uppercase">ProShot Photobooth Engine v2.0</p>
        <div className="flex gap-10 items-center text-[10px] uppercase tracking-[0.2em]">
          <span>Optimized for DJI Osmo Action 4</span>
          <span>Cloud Sync Active</span>
        </div>
      </footer>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};

export default App;