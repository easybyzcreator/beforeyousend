import { useState, useRef } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import { 
  AlertCircle, 
  CheckCircle2, 
  MessageSquare, 
  Send, 
  RefreshCw, 
  ShieldAlert,
  Smile,
  Briefcase,
  Zap,
  Coffee,
  Copy,
  Check,
  Mic,
  Square,
  Image as ImageIcon,
  Reply,
  Info,
  Heart,
  UserX,
  Users,
  Clock,
  Ghost
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';

// Initialize Gemini API
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

interface AnalysisResult {
  conflictRisk: number;
  needyLevel: number;
  regretRisk: number;
  ghostingProb: number;
  tones: string[];
  explanation: string;
  suggestedRewrite: string;
  mancadaAlert?: string;
}

type ToneOption = 'professional' | 'friendly' | 'calm' | 'direct';
type AppMode = 'analyze' | 'respond';
type RelationshipType = 'crush' | 'ex' | 'boss' | 'family' | 'friend' | 'general';

export default function App() {
  const [message, setMessage] = useState('');
  const [context, setContext] = useState('');
  const [mode, setMode] = useState<AppMode>('analyze');
  const [relationship, setRelationship] = useState<RelationshipType>('general');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTone, setActiveTone] = useState<ToneOption | null>(null);
  const [copied, setCopied] = useState(false);

  // Media states
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setError(null);
    } catch (err) {
      setError("Não foi possível acessar o microfone.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
      setError(null);
    }
  };

  const blobToBase64 = (blob: Blob | File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = (reader.result as string).split(',')[1];
        resolve(base64String);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const analyzeMessage = async (targetTone?: ToneOption) => {
    if (!message.trim() && !audioBlob && !imageFile) return;

    setLoading(true);
    setError(null);
    if (!targetTone) {
      setResult(null);
      setActiveTone(null);
    } else {
      setActiveTone(targetTone);
    }

    try {
      const systemInstruction = `Você é o "Filtro Anti-Vergonha", um amigo sincero e especialista em inteligência emocional e social.
      Seu objetivo é salvar o usuário de arrependimentos, brigas, carência excessiva e vácuos.
      REGRAS CRÍTICAS:
      1. Responda SEMPRE no mesmo idioma da entrada.
      2. Analise os seguintes indicadores (0-100): Risco de Conflito, Nível de Carência, Risco de Arrependimento, Probabilidade de Vácuo.
      3. Seja direto e sincero. Se a mensagem for uma "mancada", avise claramente no campo 'mancadaAlert'.
      4. Considere o tipo de relacionamento: ${relationship}.
      5. Se houver imagem (print), analise o contexto visual da conversa.`;

      let prompt = "";
      if (mode === 'analyze') {
        prompt = `Analise esta mensagem que pretendo enviar para meu/minha ${relationship}: "${message}". 
                 Contexto: "${context}".
                 ${targetTone ? `Reescreva em tom ${targetTone}.` : "Avalie o risco social/emocional."}`;
      } else {
        prompt = `Recebi isto de meu/minha ${relationship}: "${message}". 
                 Contexto: "${context}".
                 Ajude-me a responder de forma ${targetTone || 'equilibrada'} sem passar vergonha.`;
      }

      const parts: any[] = [{ text: prompt }];
      
      if (audioBlob) {
        const base64Audio = await blobToBase64(audioBlob);
        parts.push({ inlineData: { mimeType: audioBlob.type, data: base64Audio } });
      }

      if (imageFile) {
        const base64Image = await blobToBase64(imageFile);
        parts.push({ inlineData: { mimeType: imageFile.type, data: base64Image } });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conflictRisk: { type: Type.NUMBER },
              needyLevel: { type: Type.NUMBER },
              regretRisk: { type: Type.NUMBER },
              ghostingProb: { type: Type.NUMBER },
              tones: { type: Type.ARRAY, items: { type: Type.STRING } },
              explanation: { type: Type.STRING },
              suggestedRewrite: { type: Type.STRING },
              mancadaAlert: { type: Type.STRING },
            },
            required: ["conflictRisk", "needyLevel", "regretRisk", "ghostingProb", "tones", "explanation", "suggestedRewrite"],
          },
        },
      });

      const data = JSON.parse(response.text || '{}');
      setResult(data);
    } catch (err) {
      console.error("Erro na análise:", err);
      setError("Ocorreu um erro ao analisar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#FDFCFB] text-brand-dark font-sans selection:bg-brand-blue/20">
      <div className="max-w-2xl mx-auto px-6 py-12 md:py-16">
        {/* Header */}
        <header className="mb-10 text-center">
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
            <img 
              src="https://i.ibb.co/yntPvQrN/patitour-2026-03-05-T165456-084.png" 
              alt="Before You Send Logo" 
              className="w-32 h-auto mx-auto mb-6 mix-blend-multiply"
            />
            <h1 className="text-4xl md:text-5xl font-black tracking-tight mb-2 text-brand-dark">
              Before You Send
            </h1>
            <p className="text-slate-500 text-lg font-medium">
              O Filtro Anti-Vergonha para suas conversas.
            </p>
          </motion.div>
        </header>

        {/* Mode Switcher */}
        <div className="flex p-1 bg-slate-100 rounded-xl mb-8">
          <button 
            onClick={() => setMode('analyze')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${mode === 'analyze' ? 'bg-white shadow-sm text-brand-dark' : 'text-slate-500 hover:text-brand-dark'}`}
          >
            <Send className="w-4 h-4" /> Analisar Envio
          </button>
          <button 
            onClick={() => setMode('respond')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${mode === 'respond' ? 'bg-white shadow-sm text-brand-dark' : 'text-slate-500 hover:text-brand-dark'}`}
          >
            <Reply className="w-4 h-4" /> Ajudar a Responder
          </button>
        </div>

        {/* Relationship Categories */}
        <div className="mb-8">
          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3 block text-center">
            Para quem é a mensagem?
          </label>
          <div className="flex flex-wrap gap-2 justify-center">
            <RelChip active={relationship === 'crush'} onClick={() => setRelationship('crush')} icon={<Heart className="w-3 h-3" />} label="Crush" />
            <RelChip active={relationship === 'ex'} onClick={() => setRelationship('ex')} icon={<UserX className="w-3 h-3" />} label="Ex" />
            <RelChip active={relationship === 'boss'} onClick={() => setRelationship('boss')} icon={<Briefcase className="w-3 h-3" />} label="Chefe" />
            <RelChip active={relationship === 'family'} onClick={() => setRelationship('family')} icon={<Users className="w-3 h-3" />} label="Família" />
            <RelChip active={relationship === 'general'} onClick={() => setRelationship('general')} icon={<Zap className="w-3 h-3" />} label="Geral" />
          </div>
        </div>

        {/* Main Input Area */}
        <section className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <Info className="w-3 h-3" /> Contexto da Treta
            </label>
            <input 
              type="text"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="Ex: Ele visualizou e não respondeu há 3 horas..."
              className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue outline-none transition-all text-sm"
            />
          </div>

          <div className="relative group">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={mode === 'analyze' ? "Escreva o que você quer mandar..." : "Cole o que você recebeu (ou anexe um print)..."}
              className="w-full h-48 p-6 rounded-2xl bg-white border border-slate-200 shadow-sm focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue transition-all outline-none text-lg resize-none placeholder:text-slate-300"
            />
            
            {/* Media Controls */}
            <div className="absolute bottom-4 left-4 flex items-center gap-2">
              {!isRecording ? (
                <button 
                  onClick={startRecording}
                  className="p-2.5 rounded-full bg-slate-100 text-slate-600 hover:bg-brand-blue hover:text-white transition-all active:scale-90"
                  title="Gravar Áudio"
                >
                  <Mic className="w-5 h-5" />
                </button>
              ) : (
                <button 
                  onClick={stopRecording}
                  className="p-2.5 rounded-full bg-rose-500 text-white animate-pulse transition-all active:scale-90"
                >
                  <Square className="w-5 h-5" />
                </button>
              )}
              
              <button 
                onClick={() => fileInputRef.current?.click()}
                className={`p-2.5 rounded-full transition-all active:scale-90 ${imageFile ? 'bg-brand-green text-white' : 'bg-slate-100 text-slate-600 hover:bg-brand-blue hover:text-white'}`}
                title="Anexar Print"
              >
                <ImageIcon className="w-5 h-5" />
              </button>
              <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />

              {(audioBlob || imageFile) && !isRecording && (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-brand-green/10 text-brand-green rounded-full text-xs font-bold">
                  <CheckCircle2 className="w-3 h-3" /> Mídia Pronta
                  <button onClick={() => {setAudioBlob(null); setImageFile(null); setImagePreview(null);}} className="ml-1 hover:text-rose-500">×</button>
                </div>
              )}
            </div>
          </div>

          {imagePreview && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="relative w-32 h-32 rounded-xl overflow-hidden border-4 border-white shadow-md">
              <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
              <button onClick={() => {setImageFile(null); setImagePreview(null);}} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1">×</button>
            </motion.div>
          )}

          <div className="space-y-4">
            <button
              onClick={() => analyzeMessage()}
              disabled={loading || (!message.trim() && !audioBlob && !imageFile)}
              className="w-full bg-brand-dark text-white py-4 px-8 rounded-xl font-black text-lg flex items-center justify-center gap-3 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none shadow-xl shadow-brand-dark/10"
            >
              {loading ? <RefreshCw className="w-6 h-6 animate-spin" /> : <Zap className="w-6 h-6 text-brand-green" />}
              {mode === 'analyze' ? 'Filtrar antes de enviar' : 'Me ajuda a responder'}
            </button>

            <div className="flex flex-wrap gap-2 justify-center">
              <ToneButton icon={<Briefcase className="w-4 h-4" />} label="Profissional" active={activeTone === 'professional'} onClick={() => analyzeMessage('professional')} disabled={loading} />
              <ToneButton icon={<Smile className="w-4 h-4" />} label="Amigável" active={activeTone === 'friendly'} onClick={() => analyzeMessage('friendly')} disabled={loading} />
              <ToneButton icon={<Coffee className="w-4 h-4" />} label="Calmo" active={activeTone === 'calm'} onClick={() => analyzeMessage('calm')} disabled={loading} />
              <ToneButton icon={<Zap className="w-4 h-4" />} label="Direto" active={activeTone === 'direct'} onClick={() => analyzeMessage('direct')} disabled={loading} />
            </div>
          </div>
        </section>

        {/* Results Section */}
        <AnimatePresence mode="wait">
          {error && <div className="mt-8 p-4 bg-rose-50 text-rose-600 rounded-xl text-center font-bold">{error}</div>}

          {result && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-12 space-y-8">
              {/* Mancada Alert */}
              {result.mancadaAlert && (
                <div className="p-6 bg-rose-600 text-white rounded-2xl flex items-start gap-4 shadow-xl shadow-rose-600/20">
                  <ShieldAlert className="w-8 h-8 shrink-0" />
                  <div>
                    <div className="font-black uppercase tracking-widest text-xs mb-1 opacity-80">ALERTA DE MANCADA</div>
                    <div className="font-bold text-lg leading-tight">{result.mancadaAlert}</div>
                  </div>
                </div>
              )}

              {/* Anti-Vergonha Metrics */}
              <div className="grid grid-cols-2 gap-4">
                <MetricCard label="Carência" value={result.needyLevel} icon={<Heart className="w-4 h-4" />} />
                <MetricCard label="Arrependimento" value={result.regretRisk} icon={<Clock className="w-4 h-4" />} />
                <MetricCard label="Risco de Briga" value={result.conflictRisk} icon={<AlertCircle className="w-4 h-4" />} />
                <MetricCard label="Chance de Vácuo" value={result.ghostingProb} icon={<Ghost className="w-4 h-4" />} />
              </div>

              {/* Cool Down Suggestion */}
              {result.regretRisk > 60 && (
                <div className="p-6 bg-brand-blue/10 border-2 border-brand-blue/30 rounded-2xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-brand-blue text-white rounded-lg"><Clock className="w-5 h-5" /></div>
                    <div className="text-brand-dark font-bold">Sugestão: Esfriar a Cabeça</div>
                  </div>
                  <div className="text-xs font-black text-brand-blue uppercase">Espere 20 min</div>
                </div>
              )}

              {/* Explanation */}
              <div className="space-y-4">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">Papo Reto</h3>
                <div className="p-6 bg-white border border-slate-100 rounded-2xl shadow-sm text-slate-600 leading-relaxed font-medium">
                  <Markdown>{result.explanation}</Markdown>
                </div>
              </div>

              {/* Suggested Rewrite */}
              <div className="space-y-4">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">Sugestão "Anti-Vergonha"</h3>
                <div className="p-8 bg-brand-dark rounded-3xl relative group">
                  <div className="text-white text-xl leading-relaxed font-medium italic relative z-10">
                    "{result.suggestedRewrite}"
                  </div>
                  <button 
                    onClick={() => copyToClipboard(result.suggestedRewrite)}
                    className="mt-6 bg-brand-green text-brand-dark px-6 py-3 rounded-xl text-sm font-black flex items-center gap-2 hover:scale-105 transition-all active:scale-95"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Copiar e Salvar' : 'Copiar para o WhatsApp'}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer */}
        <footer className="mt-20 w-full bg-transparent pt-16 pb-10 flex flex-col items-center gap-4">
          <span className="text-[10px] uppercase tracking-[0.4em] text-slate-400 font-bold">
            Desenvolvido por
          </span>
          <a 
            href="https://www.easybyzcreator.com" 
            target="_blank" 
            rel="noopener noreferrer"
            className="block transition-all duration-700 active:scale-95"
          >
            <img 
              src="https://i.ibb.co/Xf0T4snH/patitour-2026-01-27-T112542-860.png" 
              alt="patitour-2026-01-27-T112542-860" 
              className="w-28 h-auto"
              referrerPolicy="no-referrer"
            />
          </a>
        </footer>
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon }: { label: string, value: number, icon: React.ReactNode }) {
  const getColor = (v: number) => {
    if (v < 30) return 'bg-brand-green';
    if (v < 70) return 'bg-brand-blue';
    return 'bg-rose-500';
  };

  return (
    <div className="p-4 bg-white border border-slate-100 rounded-2xl shadow-sm">
      <div className="flex items-center gap-2 text-slate-400 mb-2">
        {icon}
        <span className="text-[10px] font-black uppercase tracking-widest">{label}</span>
      </div>
      <div className="flex items-end gap-2">
        <span className="text-2xl font-black text-brand-dark leading-none">{value}%</span>
        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden mb-1">
          <motion.div 
            initial={{ width: 0 }} 
            animate={{ width: `${value}%` }} 
            className={`h-full ${getColor(value)}`} 
          />
        </div>
      </div>
    </div>
  );
}

function RelChip({ label, icon, active, onClick }: { label: string, icon: React.ReactNode, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider transition-all ${active ? 'bg-brand-dark text-white shadow-md' : 'bg-white text-slate-400 border border-slate-200 hover:border-brand-blue hover:text-brand-blue'}`}
    >
      {icon} {label}
    </button>
  );
}

function ToneButton({ icon, label, onClick, active, disabled }: { 
  icon: React.ReactNode, 
  label: string, 
  onClick: () => void,
  active?: boolean,
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`
        flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-black transition-all
        ${active 
          ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' 
          : 'bg-white text-slate-500 border border-slate-200 hover:border-brand-blue hover:text-brand-blue'
        }
        disabled:opacity-50 disabled:pointer-events-none active:scale-95
      `}
    >
      {icon}
      {label}
    </button>
  );
}
