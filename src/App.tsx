/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Palette, Upload, Image as ImageIcon, Download, Sparkles, X, Loader2, Zap, Cpu, LogIn, LogOut, History, User as UserIcon, PenTool, Hash } from 'lucide-react';
import { generateSketch, RenderStyle } from './services/geminiService';
import { applyLocalSketchFilter } from './lib/filters';
import { auth, loginWithGoogle, logout, saveSketch, subscribeToSketches, Sketch as SketchType } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';

type Mode = 'AI' | 'LOCAL';

interface VariationResult {
  style: RenderStyle;
  url: string;
  isLoading: boolean;
  error: string | null;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [history, setHistory] = useState<SketchType[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('LOCAL');
  const [variations, setVariations] = useState<VariationResult[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user) {
      const unsubscribe = subscribeToSketches(user.uid, (sketches) => {
        setHistory(sketches);
      });
      return () => unsubscribe();
    } else {
      setHistory([]);
    }
  }, [user]);

  const STYLES: RenderStyle[] = ['PENCIL', 'CHARCOAL', 'INK', 'MINIMAL', 'CROSSHATCH'];
  const [activeStyle, setActiveStyle] = useState<RenderStyle>('PENCIL');

  const handleSaveToHistory = async (url: string, p: string, m: Mode, s: string = 'DEFAULT') => {
    if (user) {
      await saveSketch(user.uid, {
        imageUrl: url,
        prompt: p || 'No prompt',
        mode: m,
        style: s
      });
    }
  };

  const generateAllVariations = async () => {
    if (!image) return;
    
    // Initialize variations state
    const initialVariations: VariationResult[] = STYLES.map(s => ({
      style: s,
      url: '',
      isLoading: true,
      error: null
    }));
    setVariations(initialVariations);
    setError(null);

    // Generate each style in parallel
    STYLES.forEach(async (style, index) => {
      try {
        const base64Image = image ? image.split(',')[1] : '';
        const url = await generateSketch(prompt, base64Image, style);
        setVariations(prev => prev.map(v => v.style === style ? { ...v, url, isLoading: false } : v));
        handleSaveToHistory(url, prompt, 'AI', style);
      } catch (err: any) {
        let msg = "Error";
        if (err?.message?.includes('429') || err?.message?.includes('quota')) {
          msg = "Quota Hit";
        }
        setVariations(prev => prev.map(v => v.style === style ? { ...v, error: msg, isLoading: false } : v));
      }
    });
  };

  const handleGenerate = async () => {
    if (!prompt && !image) return;
    
    setIsLoading(true);
    setError(null);
    try {
      if (mode === 'LOCAL' && image) {
        const sketch = await applyLocalSketchFilter(image);
        setResult(sketch);
        handleSaveToHistory(sketch, "Artisan Filter", 'LOCAL');
      } else {
        const base64Image = image ? image.split(',')[1] : undefined;
        const sketch = await generateSketch(prompt, base64Image, activeStyle);
        setResult(sketch);
        handleSaveToHistory(sketch, prompt, mode, activeStyle);
      }
    } catch (err: any) {
      if (err?.message?.includes('429') || err?.message?.includes('quota')) {
        setError("The free AI quota has expired for today. Would you like to try the 'Professional Filter' instead?");
      } else {
        setError(err?.message || "An error occurred during processing.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setImage(base64);
        triggerAutoGenerate(base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerAutoGenerate = async (base64Image: string) => {
    setIsLoading(true);
    setError(null);
    try {
      if (mode === 'LOCAL') {
        const sketch = await applyLocalSketchFilter(base64Image);
        setResult(sketch);
      } else {
        const pureBase64 = base64Image.split(',')[1];
        const sketch = await generateSketch('', pureBase64);
        setResult(sketch);
        handleSaveToHistory(sketch, "Auto-gen", mode);
      }
    } catch (err: any) {
      console.error("Auto-generate error:", err);
      const msg = err?.message || JSON.stringify(err);
      if (msg.includes('429') || msg.includes('quota')) {
        setError("Our Studio Engine is currently reserved. Try the High-Fidelity mode for an instant sketch!");
      } else {
        setError("The workshop is experiencing a delay. Please try a manual sketch or use the Artisan Filter.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const downloadImage = () => {
    if (!result) return;
    const link = document.createElement('a');
    link.href = result;
    link.download = `sketch-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0F0F12] flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          className="w-8 h-8 border-2 border-[#EBC173]/20 border-t-[#EBC173] rounded-full"
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0F0F12] text-[#FAF9F6] font-sans flex flex-col items-center justify-center p-6" dir="ltr">
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#EBC173 0.5px, transparent 0.5px)', backgroundSize: '40px 40px' }} />
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full text-center space-y-12 relative z-10"
        >
          <div className="space-y-4">
            <div className="w-24 h-24 border-2 border-[#EBC173] rounded-sm flex items-center justify-center mx-auto mb-8 relative">
              <div className="absolute inset-0 border border-[#EBC173]/10 rotate-12"></div>
              <PenTool className="w-12 h-12 text-[#EBC173]" />
            </div>
            <p className="text-[12px] uppercase tracking-[0.6em] text-[#EBC173] font-bold">Monochrome Character Engine</p>
          </div>

          <div className="space-y-6">
            <p className="text-[#555] text-sm leading-relaxed max-w-xs mx-auto">
              Precision drafts, architectural line-work, and pure monochrome character studies.
            </p>
            <button
              onClick={loginWithGoogle}
              className="w-full py-4 bg-white text-black rounded-full font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-[#EBC173] transition-all transform hover:scale-[1.02] shadow-2xl"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>
          </div>

          <div className="pt-12 flex justify-center gap-8 text-[#333] text-[9px] uppercase tracking-widest">
            <span>Concept Art</span>
            <span>Hand Drawn</span>
            <span>High Fidelity</span>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0F0F12] text-[#FAF9F6] font-sans flex flex-col" dir="ltr">
      {/* Header Navigation */}
      <nav className="h-20 border-b border-[#1A1A1E] px-6 md:px-12 flex items-center justify-between bg-[#0F0F12] sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 border border-[#EBC173] rounded-sm flex items-center justify-center">
            <PenTool className="w-5 h-5 text-[#EBC173]" />
          </div>
          <div>
            <span className="text-[8px] uppercase tracking-[0.4em] text-[#EBC173] font-bold">Studio Archive</span>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="hidden md:flex gap-8 text-[10px] uppercase tracking-[0.2em] font-medium text-[#555]">
            <button 
              onClick={() => setShowHistory(true)}
              className="flex items-center gap-2 hover:text-white transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              History
            </button>
            <div className="h-4 w-px bg-[#1A1A1E]"></div>
            <div className="flex items-center gap-2 text-[#EBC173]">
              <span className="hidden lg:inline">{user.displayName}</span>
              <img src={user.photoURL || ''} alt="User" className="w-6 h-6 rounded-full border border-[#EBC173]/20" />
            </div>
          </div>
          <button 
            onClick={logout}
            className="p-2 text-[#555] hover:text-red-500 transition-colors"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {/* Main Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Sidebar Controls */}
        <aside className="w-full lg:w-[380px] border-r border-[#1A1A1E] p-8 flex flex-col gap-10 bg-[#121215] overflow-y-auto">
          <section>
            <h2 className="text-[10px] uppercase tracking-[0.15em] text-[#555] mb-4 font-bold">Studio Mode</h2>
            <div className="grid grid-cols-2 p-1 bg-[#1A1A1E] rounded-xl border border-[#26262A]">
              <button 
                onClick={() => setMode('LOCAL')}
                className={`py-3 rounded-lg text-[10px] font-bold flex flex-col items-center gap-1 transition-all
                  ${mode === 'LOCAL' ? 'bg-[#EBC173] text-black shadow-lg shadow-[#EBC173]/20' : 'text-[#555] hover:text-white'}`}
              >
                <Zap className="w-4 h-4" />
                Artisan Filter
              </button>
              <button 
                onClick={() => setMode('AI')}
                className={`py-3 rounded-lg text-[10px] font-bold flex flex-col items-center gap-1 transition-all
                  ${mode === 'AI' ? 'bg-[#EBC173] text-black shadow-lg shadow-[#EBC173]/20' : 'text-[#555] hover:text-white'}`}
              >
                <Cpu className="w-4 h-4" />
                Draft Engine
              </button>
            </div>
            <p className="mt-2 text-[9px] text-[#444] text-center italic leading-tight">
              {mode === 'LOCAL' ? 'Converts your photo into a classic pencil study.' : 'Re-imagines the character in new poses and silhouettes.'}
            </p>
          </section>

          <section>
            <h2 className="text-[10px] uppercase tracking-[0.15em] text-[#555] mb-4 font-bold">Concept Workshop</h2>
            <button 
              onClick={generateAllVariations}
              disabled={!image || isLoading}
              className={`w-full py-4 rounded-xl text-[11px] font-bold uppercase tracking-widest flex items-center justify-center gap-3 transition-all
                ${!image || isLoading ? 'bg-[#1A1A1E] text-[#333] cursor-not-allowed' : 'bg-white text-black hover:bg-[#EBC173] shadow-xl shadow-white/5'}`}
            >
              <Sparkles className="w-4 h-4" />
              Generate Portfolio
            </button>
            <p className="mt-2 text-[9px] text-[#444] text-center italic">Create 5 distinct artistic versions of your character</p>
          </section>

          <section>
            <h2 className="text-[10px] uppercase tracking-[0.15em] text-[#555] mb-4 font-bold">Source of Inspiration</h2>
            <div 
              onClick={() => fileInputRef.current?.click()}
              className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer group
                ${image ? 'border-[#EBC173] bg-[#EBC173]/5' : 'border-[#26262A] hover:border-[#EBC173]/50 bg-[#141417]'}`}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImageUpload} 
                accept="image/*" 
                className="hidden" 
              />
              {image ? (
                <div className="relative">
                  <img src={image} alt="Uploaded" className="mx-auto h-24 w-auto rounded shadow-lg object-cover mb-2" />
                  <button 
                    onClick={(e) => { e.stopPropagation(); setImage(null); }}
                    className="absolute -top-3 -right-3 p-1.5 bg-black border border-[#EBC173] rounded-full text-[#EBC173] hover:bg-[#EBC173] hover:text-black transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                  <p className="text-[10px] text-[#EBC173]">Image Selected</p>
                </div>
              ) : (
                <>
                  <Upload className="w-6 h-6 mx-auto mb-3 text-[#333] group-hover:text-[#EBC173] transition-colors" />
                  <p className="text-xs text-[#666]">Upload reference photo</p>
                  <p className="text-[9px] text-[#333] mt-1 italic">JPG, PNG, TIFF</p>
                </>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-[10px] uppercase tracking-[0.15em] text-[#555] mb-4 font-bold">Artistic Context (Optional)</h2>
            <textarea 
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. 'Action pose', 'Thinking', 'Gothic look'"
              className="w-full bg-[#1A1A1E] border border-[#26262A] rounded-lg p-4 text-sm text-[#FAF9F6] focus:outline-none focus:border-[#EBC173] transition-colors resize-none h-24 placeholder:text-[#333]"
            ></textarea>
          </section>

          <section>
            <h2 className="text-[10px] uppercase tracking-[0.15em] text-[#555] mb-4 font-bold">Drawing Medium</h2>
            <div className="grid grid-cols-2 gap-2">
              {STYLES.map(s => (
                <button 
                  key={s}
                  onClick={() => { setActiveStyle(s); setMode('AI'); }}
                  className={`px-3 py-2 text-[10px] font-bold rounded-md uppercase transition-all
                    ${activeStyle === s ? 'bg-[#EBC173] text-black' : 'bg-[#121215] text-[#555] border border-[#26262A] hover:text-white'}`}
                >
                  {s.toLowerCase()}
                </button>
              ))}
            </div>
          </section>

          <div className="mt-auto pt-8">
            <button
              onClick={handleGenerate}
              disabled={isLoading || (!prompt && !image)}
              className={`w-full py-4 rounded-full font-bold text-xs uppercase tracking-widest transition-all
                ${isLoading || (!prompt && !image) 
                  ? 'bg-[#1A1A1E] text-[#333] border border-[#26262A] cursor-not-allowed' 
                  : 'bg-white text-black hover:bg-[#EBC173] hover:scale-[1.02] shadow-[0_10px_20px_rgba(0,0,0,0.4)]'}`}
            >
              {isLoading ? 'Processing...' : 'Finalize Artisan Sketch'}
            </button>
            {error && <p className="text-[10px] text-red-500 mt-4 text-center">{error}</p>}
          </div>
        </aside>

        {/* Preview Area */}
        <section className="flex-1 bg-[#0F0F12] p-6 lg:p-16 flex flex-col items-center justify-center relative overflow-hidden">
          {/* Subtle grid background */}
          <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#EBC173 0.5px, transparent 0.5px)', backgroundSize: '30px 30px' }} />
          
          <div className="relative group max-w-full">
            {/* Canvas Container */}
            <div className={`relative transition-all duration-700 aspect-square w-full max-w-[600px] bg-[#FDFDFB] rounded-sm shadow-[0_50px_100px_-20px_rgba(0,0,0,0.9)] flex items-center justify-center overflow-hidden
              ${result ? 'p-8 md:p-16' : 'p-4'}`}>
              
              <AnimatePresence mode="wait">
                {result ? (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, filter: 'blur(10px)' }}
                    animate={{ opacity: 1, filter: 'blur(0px)' }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 1.5 }}
                    className="relative w-full h-full"
                  >
                    <img 
                      src={result} 
                      alt="Artistic result" 
                      className="w-full h-full object-contain filter contrast-125 brightness-95 rounded-sm mix-blend-multiply"
                      referrerPolicy="no-referrer"
                    />
                    {/* Signature effect */}
                    <div className="absolute bottom-[-10px] left-0 font-serif italic text-[12px] text-[#2A2A2A]/40 -rotate-2 select-none">
                      Aethelis Studio • Artisan No. {Math.floor(Math.random() * 9000) + 1000}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="placeholder"
                    className="text-center space-y-6 max-w-xs"
                  >
                    <div className="w-16 h-16 border border-[#EBC173]/20 rounded-full flex items-center justify-center mx-auto">
                      <Sparkles className="w-8 h-8 text-[#EBC173]/10" />
                    </div>
                    <div className="space-y-2">
                      <h4 className="text-[#2A2A2A] font-serif italic text-2xl">Awaiting your brush...</h4>
                      <p className="text-[#2A2A2A]/40 text-[10px] leading-relaxed uppercase tracking-widest"> 
                        Your handcrafted sketch will appear here
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Floating controls */}
              {result && (
                <div className="absolute top-6 right-6 flex flex-col gap-3 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-x-4 group-hover:translate-x-0">
                  <motion.button 
                    onClick={handleGenerate}
                    animate={result ? { scale: [1, 1.1, 1] } : {}}
                    transition={{ repeat: Infinity, duration: 2 }}
                    className="w-10 h-10 bg-[#EBC173] hover:bg-white text-black rounded-full flex items-center justify-center border border-white/10 transition-colors shadow-xl"
                    title="New Style"
                  >
                    <Sparkles className="w-4 h-4" />
                  </motion.button> 
                  <button 
                    onClick={downloadImage}
                    className="w-10 h-10 bg-black/90 hover:bg-[#EBC173] text-white hover:text-black rounded-full flex items-center justify-center border border-white/10 transition-colors shadow-xl"
                    title="Download"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => setResult(null)}
                    className="w-10 h-10 bg-black/90 hover:bg-red-900 text-white rounded-full flex items-center justify-center border border-white/10 transition-colors shadow-xl"
                    title="Clear"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Loader overlay */}
              {isLoading && (
                <div className="absolute inset-0 bg-[#FDFDFB]/80 backdrop-blur-[2px] flex flex-col items-center justify-center z-20 text-center px-4">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                    className="w-12 h-12 border-2 border-[#EBC173]/20 border-t-[#EBC173] rounded-full"
                  />
                  <p className="mt-4 text-[#EBC173] text-[10px] font-bold uppercase tracking-[0.3em] animate-pulse">Preparing canvas...</p>
                  <p className="text-[10px] text-[#2A2A2A]/40 mt-2">Reimagining subject with new artistic depth</p>
                </div>
              )}
            </div>
          </div>

          {/* Aesthetic Controls (Visual only as per design) */}
          <div className="mt-16 flex flex-wrap gap-12 opacity-40">
            <div className="flex flex-col items-center gap-3">
              <span className="text-[10px] text-[#555] uppercase tracking-[0.2em] font-bold">Line Weight</span>
              <div className="w-40 h-[1px] bg-[#1A1A1E] relative">
                <div className="absolute w-2 h-2 bg-[#EBC173] rounded-full -top-[3.5px] left-1/3 shadow-[0_0_10px_#EBC173]"></div>
              </div>
            </div>
            <div className="flex flex-col items-center gap-3">
              <span className="text-[10px] text-[#555] uppercase tracking-[0.2em] font-bold">Human Touch</span>
              <div className="w-40 h-[1px] bg-[#1A1A1E] relative">
                <div className="absolute w-2 h-2 bg-[#EBC173] rounded-full -top-[3.5px] left-2/3 shadow-[0_0_10px_#EBC173]"></div>
              </div>
            </div>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 p-4 bg-red-900/20 border border-red-500/30 rounded-xl text-center space-y-3"
            >
              <p className="text-red-400 text-[10px] leading-relaxed">
                {error.includes('quota') ? 'Studio Engine is currently busy. Try our High-Fidelity filter instead.' : error}
              </p>
              {error.includes('quota') && (
                <button 
                  onClick={() => { setMode('LOCAL'); handleGenerate(); }}
                  className="w-full py-2 bg-[#EBC173] text-black text-[9px] font-bold uppercase tracking-widest rounded-lg hover:bg-white transition-colors"
                >
                  Switch to Artisan Engine
                </button>
              )}
            </motion.div>
          )}
        </section>
        {/* Variations Grid */}
        {variations.length > 0 && (
          <section className="mt-12 bg-[#0F0F12] p-8 border-t border-[#1A1A1E]">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-[10px] uppercase tracking-[0.2em] text-[#555] font-bold">Artisan Styles Portfolio</h3>
              <div className="h-px flex-1 bg-[#1A1A1E] px-4"></div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {variations.map((v, i) => (
                <motion.div 
                  key={v.style}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="group relative aspect-square bg-[#121215] border border-[#26262A] rounded-xl overflow-hidden hover:border-[#EBC173]/50 transition-all shadow-2xl"
                >
                  {v.isLoading ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#121215]">
                      <Loader2 className="w-5 h-5 text-[#EBC173] animate-spin" />
                      <span className="text-[8px] text-[#444] uppercase tracking-tighter">{v.style}</span>
                    </div>
                  ) : v.error ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-red-950/10 p-2 text-center">
                      <X className="w-4 h-4 text-red-500/50" />
                      <span className="text-[8px] text-red-500/50 uppercase">{v.error}</span>
                    </div>
                  ) : (
                    <>
                      <img 
                        src={v.url} 
                        alt={v.style} 
                        className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500"
                        title={v.style}
                      />
                      <div className="absolute bottom-0 inset-x-0 p-2 bg-gradient-to-t from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="flex items-center justify-between">
                          <span className="text-[8px] font-bold text-white uppercase tracking-widest">{v.style}</span>
                          <button 
                            onClick={() => {
                              const link = document.createElement('a');
                              link.href = v.url;
                              link.download = `${v.style}_variation.png`;
                              link.click();
                            }}
                            className="p-1 hover:text-[#EBC173] text-white transition-colors"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </motion.div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Footer Info */}
      <footer className="h-12 border-t border-[#1A1A1E] bg-[#0F0F12] px-6 md:px-12 flex items-center justify-between text-[8px] md:text-[10px] text-[#333] tracking-widest uppercase">
        <div className="flex items-center gap-4">
          <div className="w-1.5 h-1.5 rounded-full bg-green-500/50 animate-pulse"></div>
          <span>System Status: Ready to Create</span>
        </div>
        <div className="flex gap-6">
          <span className="text-[#333]">All Rights Reserved</span>
        </div>
      </footer>
      {/* History Modal */}
      <AnimatePresence>
        {showHistory && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#121215] border border-[#1A1A1E] rounded-3xl w-full max-w-4xl max-h-[80vh] flex flex-col overflow-hidden"
            >
              <div className="p-8 border-b border-[#1A1A1E] flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-mono uppercase tracking-widest font-black">Archives</h3>
                  <p className="text-[9px] uppercase tracking-widest text-[#555] mt-1">Cataloged studies and character drafts</p>
                </div>
                <button 
                  onClick={() => setShowHistory(false)}
                  className="p-2 hover:bg-[#1A1A1E] rounded-full transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-8">
                {history.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center opacity-20 space-y-4">
                    <History className="w-12 h-12" />
                    <p className="uppercase tracking-[0.2em] text-[10px]">No archives found</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {history.map((sketch) => (
                      <div key={sketch.id} className="group relative aspect-square bg-[#1A1A1E] rounded-xl overflow-hidden border border-[#26262A] hover:border-[#EBC173]/50 transition-all">
                        <img 
                          src={sketch.imageUrl} 
                          alt={sketch.prompt} 
                          className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500" 
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-4 text-center">
                          <p className="text-[8px] font-bold text-white uppercase tracking-tighter line-clamp-2 mb-2">{sketch.prompt}</p>
                          <div className="flex gap-2">
                             <button 
                              onClick={() => {
                                setResult(sketch.imageUrl);
                                setShowHistory(false);
                              }}
                              className="w-8 h-8 bg-white text-black rounded-full flex items-center justify-center hover:bg-[#EBC173] transition-colors"
                            >
                              <ImageIcon className="w-3 h-3" />
                            </button>
                            <button 
                              onClick={() => {
                                const link = document.createElement('a');
                                link.href = sketch.imageUrl;
                                link.download = `sketch-${sketch.id}.png`;
                                link.click();
                              }}
                              className="w-8 h-8 bg-black border border-[#EBC173]/20 text-white rounded-full flex items-center justify-center hover:bg-[#EBC173] hover:text-black transition-colors"
                            >
                              <Download className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
