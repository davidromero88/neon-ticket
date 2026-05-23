import { useEffect, useRef, useState } from 'react';
import type { Credentials, Producto, Ticket } from './types';
import { extractTicket, fileToBase64, saveToSheet } from './services/api';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CameraIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  InfoIcon,
  SendIcon,
  SettingsIcon,
  TrashIcon,
  XIcon,
  ZapIcon,
} from './components/icons';

const STORAGE_KEY = 'neon.credentials';
const BANNER_KEY = 'neon.install-banner-dismissed';

function isInstalledPWA(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // iOS Safari
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function loadCredentials(): Credentials {
  const empty: Credentials = { geminiApiKey: '', sheetsWebAppUrl: '', sheetsToken: '' };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Credentials>;
    return {
      geminiApiKey: parsed.geminiApiKey ?? '',
      sheetsWebAppUrl: parsed.sheetsWebAppUrl ?? '',
      sheetsToken: parsed.sheetsToken ?? '',
    };
  } catch {
    return empty;
  }
}

function saveCredentials(creds: Credentials) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(creds));
}

function credsComplete(c: Credentials): boolean {
  return !!(c.geminiApiKey && c.sheetsWebAppUrl && c.sheetsToken);
}

type View = 'scan' | 'config';

export default function App() {
  const [creds, setCreds] = useState<Credentials>(loadCredentials);
  const [view, setView] = useState<View>(() => (credsComplete(loadCredentials()) ? 'scan' : 'config'));

  return (
    <div className="min-h-screen bg-black text-cyan-100 font-mono">
      <Header view={view} setView={setView} />
      <InstallBanner />
      <main className="max-w-xl mx-auto px-4 py-6">
        {view === 'scan' ? (
          <ScanView creds={creds} />
        ) : (
          <ConfigView
            creds={creds}
            onSave={(c) => {
              setCreds(c);
              saveCredentials(c);
              if (credsComplete(c)) setView('scan');
            }}
          />
        )}
      </main>
    </div>
  );
}

function InstallBanner() {
  const [visible, setVisible] = useState(
    () => !isInstalledPWA() && localStorage.getItem(BANNER_KEY) !== '1',
  );

  if (!visible) return null;

  return (
    <div className="border-b border-fuchsia-500/30 bg-fuchsia-950/30">
      <div className="max-w-xl mx-auto px-4 py-3 flex items-start gap-3 text-xs">
        <InfoIcon className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />
        <p className="flex-1 text-cyan-200/90 leading-relaxed">
          Tu API key se guarda en este navegador. Para mayor seguridad,{' '}
          <span className="text-lime-300">instalá la app en tu celular</span> (menú del
          navegador → <em>Instalar app</em> / <em>Agregar a pantalla de inicio</em>) en lugar
          de usarla en una pestaña de escritorio.
        </p>
        <button
          onClick={() => {
            localStorage.setItem(BANNER_KEY, '1');
            setVisible(false);
          }}
          className="text-cyan-400 hover:text-fuchsia-300 shrink-0 px-2 -mt-1 text-base leading-none"
          aria-label="Descartar"
          title="Descartar"
        >
          <XIcon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function Header({ view, setView }: { view: View; setView: (v: View) => void }) {
  return (
    <header className="border-b border-fuchsia-500/40 shadow-[0_0_20px_rgba(217,70,239,0.35)]">
      <div className="max-w-xl mx-auto px-4 py-4 flex items-center justify-between">
        <h1
          className="text-2xl font-bold tracking-widest text-fuchsia-400"
          style={{ textShadow: '0 0 8px #e879f9, 0 0 18px #d946ef' }}
        >
          NEON
          <span className="text-cyan-300 ml-2" style={{ textShadow: '0 0 8px #67e8f9' }}>
            ▮ TICKETS
          </span>
        </h1>
        <button
          onClick={() => setView(view === 'scan' ? 'config' : 'scan')}
          className="px-3 py-2 text-xs uppercase tracking-widest border border-cyan-400 text-cyan-300 hover:bg-cyan-400 hover:text-black hover:shadow-[0_0_15px_#22d3ee] transition inline-flex items-center gap-2"
        >
          {view === 'scan' ? (
            <>
              <SettingsIcon className="w-4 h-4" />
              Config
            </>
          ) : (
            <>
              <ArrowLeftIcon className="w-4 h-4" />
              Volver
            </>
          )}
        </button>
      </div>
    </header>
  );
}

function ConfigView({
  creds,
  onSave,
}: {
  creds: Credentials;
  onSave: (c: Credentials) => void;
}) {
  const [apiKey, setApiKey] = useState(creds.geminiApiKey);
  const [url, setUrl] = useState(creds.sheetsWebAppUrl);
  const [token, setToken] = useState(creds.sheetsToken);
  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  function generateToken() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setToken(hex);
    setShowToken(true);
  }

  async function copyToken() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
    } catch {
      // Fallback para navegadores sin clipboard API (http, iOS viejos).
      const ta = document.createElement('textarea');
      ta.value = token;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <form
      className="space-y-6"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          geminiApiKey: apiKey.trim(),
          sheetsWebAppUrl: url.trim(),
          sheetsToken: token.trim(),
        });
        setSaved(true);
        setTimeout(() => setSaved(false), 1500);
      }}
    >
      <h2
        className="text-xl text-lime-300 uppercase tracking-widest"
        style={{ textShadow: '0 0 8px #a3e635' }}
      >
        ▸ Configuración
      </h2>
      <p className="text-sm text-cyan-200/70">
        Las credenciales se guardan únicamente en este navegador. Mirá{' '}
        <code className="text-fuchsia-300">SETUP_GUIDE.md</code> si necesitás ayuda para obtenerlas.
      </p>

      <Field
        label="Gemini API Key"
        value={apiKey}
        onChange={setApiKey}
        placeholder="AIzaSy..."
        type="password"
        autoComplete="new-password"
      />
      <Field
        label="Google Sheets Web App URL"
        value={url}
        onChange={setUrl}
        placeholder="https://script.google.com/macros/s/.../exec"
        autoComplete="off"
      />

      <div className="space-y-2">
        <Field
          label="Sheets Token (compartido con el Apps Script)"
          value={token}
          onChange={setToken}
          placeholder="Pegá o generá un token"
          type={showToken ? 'text' : 'password'}
          autoComplete="new-password"
        />
        <div className="flex flex-wrap gap-4 text-xs uppercase tracking-widest">
          <button
            type="button"
            onClick={generateToken}
            className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-fuchsia-300"
          >
            <ZapIcon className="w-3.5 h-3.5" />
            generar
          </button>
          <button
            type="button"
            onClick={() => setShowToken((v) => !v)}
            className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-fuchsia-300 disabled:opacity-40"
            disabled={!token}
          >
            {showToken ? (
              <>
                <EyeOffIcon className="w-3.5 h-3.5" />
                ocultar
              </>
            ) : (
              <>
                <EyeIcon className="w-3.5 h-3.5" />
                mostrar
              </>
            )}
          </button>
          <button
            type="button"
            onClick={copyToken}
            className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-fuchsia-300 disabled:opacity-40"
            disabled={!token}
          >
            {copied ? (
              <>
                <CheckIcon className="w-3.5 h-3.5" />
                copiado
              </>
            ) : (
              <>
                <CopyIcon className="w-3.5 h-3.5" />
                copiar
              </>
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        className="w-full py-4 bg-fuchsia-500 text-black font-bold uppercase tracking-widest border border-fuchsia-300 shadow-[0_0_20px_#e879f9] hover:shadow-[0_0_35px_#e879f9] transition"
      >
        Guardar
      </button>

      {saved && (
        <p className="text-lime-300 text-center text-sm" style={{ textShadow: '0 0 6px #a3e635' }}>
          ✓ Credenciales guardadas
        </p>
      )}
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-xs uppercase tracking-widest text-cyan-300">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full px-3 py-3 bg-black border border-cyan-500/60 text-cyan-100 placeholder-cyan-700 focus:outline-none focus:border-fuchsia-400 focus:shadow-[0_0_15px_#e879f9]"
      />
    </label>
  );
}

type Stage =
  | { kind: 'idle' }
  | { kind: 'preview'; file: File; url: string }
  | { kind: 'loading' }
  | { kind: 'review'; ticket: Ticket }
  | { kind: 'sending' }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

function ScanView({ creds }: { creds: Credentials }) {
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const fileInput = useRef<HTMLInputElement>(null);

  const missingCreds = !credsComplete(creds);
  const MAX_FILE_BYTES = 5 * 1024 * 1024;

  function pick() {
    fileInput.current?.click();
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      setStage({ kind: 'error', message: 'El archivo no es una imagen.' });
      return;
    }
    if (f.size > MAX_FILE_BYTES) {
      const mb = (f.size / 1024 / 1024).toFixed(1);
      setStage({ kind: 'error', message: `Imagen muy grande (${mb}MB). Límite: 5MB.` });
      return;
    }
    setStage({ kind: 'preview', file: f, url: URL.createObjectURL(f) });
  }

  async function process(file: File) {
    setStage({ kind: 'loading' });
    try {
      const { base64, mimeType } = await fileToBase64(file);
      const ticket = await extractTicket(base64, mimeType, creds.geminiApiKey);
      setStage({ kind: 'review', ticket });
    } catch (err) {
      setStage({ kind: 'error', message: (err as Error).message });
    }
  }

  async function send(ticket: Ticket) {
    setStage({ kind: 'sending' });
    try {
      await saveToSheet(ticket, creds.sheetsWebAppUrl, creds.sheetsToken);
      setStage({ kind: 'done' });
    } catch (err) {
      setStage({ kind: 'error', message: (err as Error).message });
    }
  }

  if (missingCreds) {
    return (
      <p className="text-fuchsia-300 text-center py-12">
        Cargá tus credenciales en <span className="underline">⚙ Config</span> para empezar.
      </p>
    );
  }

  return (
    <section className="space-y-6">
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onFile}
      />

      {stage.kind === 'idle' && (
        <button
          onClick={pick}
          className="w-full py-10 bg-black border-2 border-cyan-400 text-cyan-300 uppercase tracking-widest text-lg shadow-[0_0_25px_#22d3ee] hover:shadow-[0_0_45px_#22d3ee] hover:bg-cyan-400 hover:text-black transition flex flex-col items-center justify-center gap-3"
        >
          <CameraIcon className="w-12 h-12" />
          <span>Escanear ticket</span>
        </button>
      )}

      {stage.kind === 'preview' && (
        <div className="space-y-4">
          <img
            src={stage.url}
            alt="preview"
            className="w-full border-2 border-fuchsia-400 shadow-[0_0_20px_#e879f9]"
          />
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setStage({ kind: 'idle' })}
              className="py-3 border border-cyan-500 text-cyan-300 uppercase tracking-widest hover:bg-cyan-500 hover:text-black transition inline-flex items-center justify-center gap-2"
            >
              <XIcon className="w-4 h-4" />
              Cancelar
            </button>
            <button
              onClick={() => process(stage.file)}
              className="py-3 bg-lime-400 text-black font-bold uppercase tracking-widest shadow-[0_0_20px_#a3e635] hover:shadow-[0_0_35px_#a3e635] transition inline-flex items-center justify-center gap-2"
            >
              <CheckIcon className="w-4 h-4" />
              Procesar
            </button>
          </div>
        </div>
      )}

      {stage.kind === 'loading' && <Spinner label="Leyendo ticket..." />}

      {stage.kind === 'review' && (
        <ReviewForm
          ticket={stage.ticket}
          onCancel={() => setStage({ kind: 'idle' })}
          onSend={send}
        />
      )}

      {stage.kind === 'sending' && <Spinner label="Enviando a Sheets..." />}

      {stage.kind === 'done' && (
        <div className="text-center space-y-4 py-8">
          <div
            className="inline-flex items-center justify-center w-16 h-16 border-2 border-lime-300 rounded-full text-lime-300"
            style={{ boxShadow: '0 0 20px #a3e635, inset 0 0 12px #84cc16' }}
          >
            <CheckIcon className="w-8 h-8" />
          </div>
          <p
            className="text-2xl text-lime-300 uppercase tracking-widest"
            style={{ textShadow: '0 0 15px #a3e635' }}
          >
            Enviado
          </p>
          <p className="text-xs text-cyan-300/70 uppercase tracking-widest">
            Verificá en tu Google Sheet
          </p>
          <button
            onClick={() => setStage({ kind: 'idle' })}
            className="px-6 py-3 border border-cyan-400 text-cyan-300 uppercase tracking-widest hover:bg-cyan-400 hover:text-black transition"
          >
            Nuevo ticket
          </button>
        </div>
      )}

      {stage.kind === 'error' && (
        <div className="space-y-4">
          <div
            className="flex items-start gap-3 text-fuchsia-300 break-words"
            style={{ textShadow: '0 0 8px #e879f9' }}
          >
            <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <p>{stage.message}</p>
          </div>
          <button
            onClick={() => setStage({ kind: 'idle' })}
            className="w-full py-3 border border-cyan-400 text-cyan-300 uppercase tracking-widest hover:bg-cyan-400 hover:text-black transition"
          >
            Reintentar
          </button>
        </div>
      )}
    </section>
  );
}

function Spinner({ label }: { label: string }) {
  return (
    <div className="text-center py-12 space-y-4">
      <div className="inline-block w-12 h-12 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin shadow-[0_0_20px_#22d3ee]" />
      <p className="text-cyan-300 uppercase tracking-widest text-sm">{label}</p>
    </div>
  );
}

function ReviewForm({
  ticket,
  onCancel,
  onSend,
}: {
  ticket: Ticket;
  onCancel: () => void;
  onSend: (t: Ticket) => void;
}) {
  const [local, setLocal] = useState(ticket.local);
  const [fecha, setFecha] = useState(ticket.fecha);
  const [productos, setProductos] = useState<Producto[]>(ticket.productos ?? []);

  useEffect(() => {
    setLocal(ticket.local);
    setFecha(ticket.fecha);
    setProductos(ticket.productos ?? []);
  }, [ticket]);

  function update(i: number, patch: Partial<Producto>) {
    setProductos((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  }

  function remove(i: number) {
    setProductos((prev) => prev.filter((_, idx) => idx !== i));
  }

  const total = productos.reduce((acc, p) => acc + (Number(p.precio_total) || 0), 0);

  return (
    <div className="space-y-5">
      <h2
        className="text-lime-300 uppercase tracking-widest"
        style={{ textShadow: '0 0 8px #a3e635' }}
      >
        ▸ Revisar
      </h2>

      <Field label="Local" value={local} onChange={setLocal} />
      <Field label="Fecha" value={fecha} onChange={setFecha} placeholder="DD/MM/AAAA" />

      <div className="space-y-3">
        {productos.map((p, i) => (
          <div
            key={i}
            className="border border-cyan-500/40 p-3 space-y-2 bg-cyan-950/20"
          >
            <input
              value={p.nombre}
              onChange={(e) => update(i, { nombre: e.target.value })}
              className="w-full px-2 py-2 bg-black border border-cyan-500/40 text-cyan-100 text-sm focus:outline-none focus:border-fuchsia-400"
              placeholder="Producto"
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <NumField
                label="Cant"
                value={p.cantidad}
                onChange={(v) => update(i, { cantidad: v })}
              />
              <NumField
                label="P.Unit"
                value={p.precio_unitario}
                onChange={(v) => update(i, { precio_unitario: v })}
              />
              <NumField
                label="Total"
                value={p.precio_total}
                onChange={(v) => update(i, { precio_total: v })}
              />
            </div>
            <button
              onClick={() => remove(i)}
              className="inline-flex items-center gap-1.5 text-xs text-fuchsia-400 hover:text-fuchsia-300 uppercase tracking-widest"
            >
              <TrashIcon className="w-3.5 h-3.5" />
              quitar
            </button>
          </div>
        ))}
      </div>

      <p className="text-right text-cyan-300 text-sm">
        Total estimado:{' '}
        <span className="text-lime-300 font-bold" style={{ textShadow: '0 0 6px #a3e635' }}>
          {total.toFixed(2)}
        </span>
      </p>

      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={onCancel}
          className="py-3 border border-cyan-500 text-cyan-300 uppercase tracking-widest hover:bg-cyan-500 hover:text-black transition inline-flex items-center justify-center gap-2"
        >
          <XIcon className="w-4 h-4" />
          Cancelar
        </button>
        <button
          onClick={() => onSend({ local, fecha, productos })}
          className="py-3 bg-fuchsia-500 text-black font-bold uppercase tracking-widest shadow-[0_0_20px_#e879f9] hover:shadow-[0_0_35px_#e879f9] transition inline-flex items-center justify-center gap-2"
        >
          <SendIcon className="w-4 h-4" />
          Enviar
        </button>
      </div>
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="space-y-1 block">
      <span className="text-cyan-400 uppercase tracking-widest">{label}</span>
      <input
        type="number"
        step="any"
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className="w-full px-2 py-2 bg-black border border-cyan-500/40 text-cyan-100 focus:outline-none focus:border-fuchsia-400"
      />
    </label>
  );
}
