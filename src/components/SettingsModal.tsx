import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Gamepad2,
  Gauge,
  Globe,
  Home,
  Maximize,
  Minimize,
  Music,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FESTIVE_PALETTE, WheelSlice } from '../types/roleta';
import { RoletaCameraMode, RoletaQualityMode } from '../three/RoletaViewport';

interface SettingsModalProps {
  open: boolean;
  cameraMode: RoletaCameraMode;
  onToggleDomeView: () => void;
  qualityMode: RoletaQualityMode;
  recommendedQuality: RoletaQualityMode;
  onChangeQualityMode: (mode: RoletaQualityMode) => void;
  volume: number;
  muted: boolean;
  onChangeVolume: (volume: number) => void;
  lookSensitivity: number;
  onChangeLookSensitivity: (sensitivity: number) => void;
  musicMuted: boolean;
  onToggleMusic: (muted: boolean) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  slices: WheelSlice[];
  removeSortedItem: boolean;
  onClose: () => void;
  onUpdateSlices: (next: WheelSlice[]) => void;
  onRestoreDefaults: () => void;
  onToggleRemoveSortedItem: (next: boolean) => void;
}

type SettingsTab = 'geral' | 'premios' | 'controles';

interface HoverTipState {
  title: string;
  shortcut?: string;
  description: string;
  rect: { left: number; top: number; right: number; bottom: number; width: number };
}

function BrassMedallionIcon({
  children,
  tone = 'slate',
}: {
  children: React.ReactNode;
  tone?: 'slate' | 'crimson' | 'emerald';
}) {
  const bezel =
    tone === 'crimson'
      ? 'from-[#fef08a] via-[#d97706] to-[#78350f]'
      : tone === 'emerald'
        ? 'from-[#fde68a] via-[#10b981]/75 to-[#064e3b]'
        : 'from-[#fde68a]/75 via-[#b45309]/55 to-[#451a03]/85';

  const face =
    tone === 'crimson'
      ? 'from-[#9c1d25] via-[#711218] to-[#42080c]'
      : tone === 'emerald'
        ? 'from-[#165e43] via-[#0d3f2d] to-[#062217]'
        : 'from-[#163445] via-[#0c212e] to-[#06131b]';

  return (
    <span
      className={`inline-flex h-9 w-9 shrink-0 rounded-full bg-gradient-to-b p-[1.5px] shadow-[0_4px_10px_rgba(0,0,0,0.48)] ${bezel}`}
    >
      <span
        className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-black/45 bg-gradient-to-b ${face} text-amber-100 shadow-[inset_0_2px_4px_rgba(255,255,255,0.14),inset_0_-3px_6px_rgba(0,0,0,0.55)]`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1.5 top-0.5 h-[40%] rounded-full bg-gradient-to-b from-white/20 to-transparent"
        />
        <span className="relative z-[1] flex items-center justify-center">{children}</span>
      </span>
    </span>
  );
}

function BrassKeyPlaque({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex items-center justify-center rounded-[5px] border border-amber-300/55 bg-gradient-to-b from-[#362310] via-[#1e1307] to-[#100a03] px-2 py-0.5 font-mono text-[11px] font-bold leading-none text-amber-100 shadow-[0_2px_5px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(254,240,138,0.24)] whitespace-nowrap">
      {children}
    </kbd>
  );
}

function BrassSwitch({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-12 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors shadow-[inset_0_2px_4px_rgba(0,0,0,0.65)] ${
        checked
          ? 'border-amber-300/75 bg-gradient-to-b from-[#165e43] to-[#08291c]'
          : 'border-amber-300/30 bg-gradient-to-b from-[#1d140e] to-[#0c1218]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full border border-amber-100/80 bg-gradient-to-b from-[#fef9c3] via-[#f59e0b] to-[#92400e] shadow-[0_2px_5px_rgba(0,0,0,0.75)] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          checked ? 'translate-x-6' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

function FloatingHeirloomTooltip({ tip }: { tip: HoverTipState | null }) {
  if (!tip || typeof window === 'undefined') return null;

  const vw = window.innerWidth;
  const maxWidth = Math.min(288, vw - 24);
  const centerX = tip.rect.left + tip.rect.width * 0.5;
  const clampedCenterX = Math.max(
    maxWidth * 0.5 + 12,
    Math.min(vw - maxWidth * 0.5 - 12, centerX)
  );
  const placeBelow = tip.rect.top < 140;
  const anchorY = placeBelow ? tip.rect.bottom + 10 : tip.rect.top - 10;

  return (
    <div
      role="tooltip"
      style={{
        left: `${clampedCenterX}px`,
        top: `${anchorY}px`,
        width: `${maxWidth}px`,
        transform: placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
      }}
      className="pointer-events-none fixed z-[80] rounded-xl bg-gradient-to-b from-[#fef08a]/75 via-[#b45309]/60 to-[#451a03]/85 p-[1.2px] shadow-[0_14px_34px_rgba(0,0,0,0.82)]"
    >
      <div className="relative overflow-hidden rounded-[10.8px] border border-black/55 bg-gradient-to-b from-[#23160d] via-[#101c25] to-[#070f16] px-3.5 py-2.5 text-left shadow-[inset_0_1px_0_rgba(254,240,138,0.22)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-white/[0.06] to-transparent"
        />
        <div className="relative flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-amber-100">
            {tip.title}
          </span>
          {tip.shortcut && <BrassKeyPlaque>{tip.shortcut}</BrassKeyPlaque>}
        </div>
        <p className="relative mt-1 text-[11.5px] leading-relaxed text-slate-200/90">
          {tip.description}
        </p>
      </div>
    </div>
  );
}

export function SettingsModal({
  open,
  cameraMode,
  onToggleDomeView,
  qualityMode,
  recommendedQuality,
  onChangeQualityMode,
  volume,
  muted,
  onChangeVolume,
  lookSensitivity,
  onChangeLookSensitivity,
  musicMuted,
  onToggleMusic,
  isFullscreen,
  onToggleFullscreen,
  slices,
  removeSortedItem,
  onClose,
  onUpdateSlices,
  onRestoreDefaults,
  onToggleRemoveSortedItem,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('premios');
  const [newLabel, setNewLabel] = useState('');
  const [hoveredTip, setHoveredTip] = useState<HoverTipState | null>(null);
  const canHoverRef = useRef(true);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      canHoverRef.current = window.matchMedia('(hover: hover)').matches;
    }
  }, []);

  useEffect(() => {
    setHoveredTip(null);
  }, [activeTab, open]);

  const showTip = useCallback(
    (
      el: HTMLElement,
      title: string,
      description: string,
      shortcut?: string
    ) => {
      if (!canHoverRef.current) return;
      const r = el.getBoundingClientRect();
      setHoveredTip({
        title,
        shortcut,
        description,
        rect: {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
        },
      });
    },
    []
  );

  const hideTip = useCallback(() => {
    setHoveredTip(null);
  }, []);

  const tipHandlers = useCallback(
    (title: string, description: string, shortcut?: string) => ({
      onMouseEnter: (e: React.MouseEvent<HTMLElement>) =>
        showTip(e.currentTarget, title, description, shortcut),
      onMouseLeave: hideTip,
    }),
    [hideTip, showTip]
  );

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    const paletteItem = FESTIVE_PALETTE[slices.length % FESTIVE_PALETTE.length];
    onUpdateSlices([
      ...slices,
      {
        id: `item-${Date.now()}`,
        label: trimmed,
        color: paletteItem.bg,
        textColor: paletteItem.text,
      },
    ]);
    setNewLabel('');
  };

  const handleRemove = (id: string) => {
    if (slices.length <= 2) return;
    onUpdateSlices(slices.filter((s) => s.id !== id));
  };

  const insideControls = [
    {
      label: 'Andar pela vila',
      keys: 'W A S D / Setas',
      desc: 'Caminha pelas trilhas nevadas ao redor das casas e da árvore. No celular, use o joystick à esquerda.',
    },
    {
      label: 'Correr',
      keys: 'Shift',
      desc: 'Segure enquanto caminha para atravessar a vila mais rápido.',
    },
    {
      label: 'Pular',
      keys: 'Espaço',
      desc: 'Salta sobre cercas, degraus e montes de neve.',
    },
    {
      label: 'Arremessar bola de neve',
      keys: 'Clique Esq.',
      desc: 'Lança uma bola de neve na direção da mira — acerte o botão dourado da roleta para girá-la ou as placas de madeira.',
    },
    {
      label: 'Pedir dicas aos duendes da vila',
      keys: 'Botão Dir.',
      desc: 'Mire em qualquer duende da vila e clique com o botão direito para ele te contar dicas valiosas de jogabilidade em um balão de fala animado.',
    },
    {
      label: 'Pegar cenouras e alimentar renas',
      keys: 'Botão Dir.',
      desc: 'Mire na cesta de cenouras perto do trenó para pegar uma cenoura, depois mire em qualquer rena para alimentá-la e aumentar sua confiança.',
    },
    {
      label: 'Fazer carinho em raposas e coelhos',
      keys: 'Botão Dir.',
      desc: 'Mire em qualquer raposa ou coelho na vila e clique com o botão direito para fazer carinho e ver corações.',
    },
    {
      label: 'Montar / descer da rena',
      keys: 'Botão Dir.',
      desc: 'Mire em qualquer rena com as mãos livres e clique com o botão direito para cavalgar (Shift galopa, Espaço salta).',
    },
  ];

  const outsideControls = [
    {
      label: 'Girar câmera e zoom',
      keys: 'Arrastar / Scroll',
      desc: 'Orbita 360° em volta do globo de neve e aproxima ou afasta a visualização.',
    },
    {
      label: 'Chacoalhar o globo',
      keys: 'F / Botão Dir. / Espaço',
      desc: 'Agita o globo fazendo flocos rodopiarem e assustando as corujas empoleiradas.',
    },
    {
      label: 'Girar a roleta',
      keys: 'Clique no centro',
      desc: 'Clique diretamente no cubo dourado no centro da roleta para iniciar o sorteio.',
    },
  ];

  const shortcutControls = [
    {
      label: 'Entrar / sair do domo',
      keys: 'Q',
      desc: 'Alterna entre a visão panorâmica 360° externa e o passeio em 1ª pessoa dentro da vila.',
    },
    {
      label: 'Chacoalhar o globo',
      keys: 'F',
      desc: 'Agita o globo de neve de fora ou de dentro do domo, fazendo os flocos rodopiarem.',
    },
    {
      label: 'Silenciar / ativar áudio',
      keys: 'M',
      desc: 'Ativa ou silencia instantaneamente música ambiente e efeitos sonoros.',
    },
    {
      label: 'Tela cheia',
      keys: 'E',
      desc: 'Expande ou restaura o tamanho da cena na tela.',
    },
    {
      label: 'Configurações',
      keys: 'C / Esc',
      desc: 'Abre ou fecha este menu a qualquer momento.',
    },
  ];

  const idealQualityLabel = recommendedQuality === 'medium' ? 'Médio' : 'Alto';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-6 bg-black/58 select-none overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="roleta-natalina-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {/* Floating Walnut & Brass Tooltip */}
      <FloatingHeirloomTooltip tip={hoveredTip} />

      {/* Stepped Burnished-Brass Outer Bezel Framing the Walnut & Crystal Instrument Panel */}
      <div className="relative my-auto w-full max-w-xl rounded-[26px] bg-gradient-to-b from-[#fef08a]/70 via-[#b45309]/55 to-[#451a03]/80 p-[1.5px] shadow-[0_28px_80px_rgba(0,0,0,0.84),0_0_40px_rgba(245,158,11,0.12)]">
        <div className="relative overflow-hidden rounded-[24.5px] border border-black/50 bg-gradient-to-b from-[#1c120b]/96 via-[#0c1822]/96 to-[#060d14]/98 text-slate-100 shadow-[inset_0_1px_0_rgba(254,240,138,0.28)]">
          {/* Subtle convex crystal dome sheen along top edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.06] to-transparent"
          />

          {/* Engraved Brass Corner Brackets */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 h-3 w-3 rounded-tl-md border-t-2 border-l-2 border-amber-300/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 h-3 w-3 rounded-tr-md border-t-2 border-r-2 border-amber-300/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-3 h-3 w-3 rounded-bl-md border-b-2 border-l-2 border-amber-300/35"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 right-3 h-3 w-3 rounded-br-md border-b-2 border-r-2 border-amber-300/35"
          />

          {/* Compact Header */}
          <div className="relative flex items-center justify-between gap-4 px-5 pt-4 pb-3.5 sm:px-6">
            <h2
              id="roleta-natalina-title"
              className="font-serif text-lg sm:text-xl font-bold tracking-wide text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
            >
              Roleta Natalina
            </h2>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar menu (Esc)"
              {...tipHandlers(
                'Fechar menu',
                'Fecha este painel e retorna imediatamente à cena natalina.',
                'Esc'
              )}
              className="group relative h-9 w-9 shrink-0 rounded-full bg-gradient-to-b from-[#fde68a]/80 via-[#b45309]/60 to-[#451a03]/85 p-[1.5px] shadow-[0_5px_14px_rgba(0,0,0,0.55)] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-[1px] active:translate-y-[1px] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer"
            >
              <span className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-black/45 bg-gradient-to-b from-[#163445] via-[#0c212e] to-[#06131b] text-amber-100 shadow-[inset_0_2px_4px_rgba(255,255,255,0.14),inset_0_-3px_6px_rgba(0,0,0,0.55)] group-hover:text-amber-50">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1.5 top-0.5 h-[40%] rounded-full bg-gradient-to-b from-white/22 to-transparent"
                />
                <X className="relative z-[1] h-4 w-4 transition-transform duration-150 group-hover:rotate-90" />
              </span>
            </button>
          </div>

          {/* Walnut & Burnished-Brass Navigation Rail */}
          <div className="px-5 sm:px-6 pb-3.5 border-b border-amber-200/12">
            <div
              role="tablist"
              aria-label="Seções do menu"
              className="grid grid-cols-3 gap-1.5 rounded-full border border-amber-300/35 bg-gradient-to-b from-[#1f130c]/92 via-[#0e1b24]/94 to-[#070f16]/96 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(254,240,138,0.18)]"
            >
              {[
                { id: 'premios' as const, label: 'Prêmios', count: slices.length, Icon: Trophy },
                { id: 'geral' as const, label: 'Ajustes', Icon: SlidersHorizontal },
                { id: 'controles' as const, label: 'Controles', Icon: Gamepad2 },
              ].map(({ id, label, count, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(id)}
                    className={`relative rounded-full transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-b from-[#fef08a] via-[#d97706] to-[#78350f] p-[1.5px] shadow-[0_4px_12px_rgba(0,0,0,0.5)]'
                        : 'p-[1.5px] hover:bg-white/[0.04]'
                    }`}
                  >
                    <span
                      className={`relative flex items-center justify-center gap-1.5 sm:gap-2 overflow-hidden rounded-full px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap ${
                        isActive
                          ? 'border border-black/40 bg-gradient-to-b from-[#9c1d25] via-[#711218] to-[#42080c] text-amber-50 shadow-[inset_0_2px_4px_rgba(254,240,138,0.22),inset_0_-3px_6px_rgba(0,0,0,0.5)]'
                          : 'text-slate-300 hover:text-amber-100'
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-3 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/20 to-transparent"
                        />
                      )}
                      <Icon
                        className={`relative z-[1] h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 ${
                          isActive ? 'text-amber-200' : 'text-amber-200/70'
                        }`}
                      />
                      <span className="relative z-[1]">
                        {label}
                        {typeof count === 'number' && (
                          <span className="ml-1 font-mono text-[11px] sm:text-xs tabular-nums opacity-85">
                            ({count})
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Body */}
          <div
            onScroll={hideTip}
            className="px-5 py-4 sm:px-6 sm:py-5 max-h-[60vh] overflow-y-auto"
          >
            {/* ============================================================== */}
            {/* TAB 1: AJUSTES                                                 */}
            {/* ============================================================== */}
            {activeTab === 'geral' && (
              <div className="divide-y divide-amber-200/12">
                {/* Camera Mode */}
                <div
                  {...tipHandlers(
                    'Visão da câmera',
                    'Alterna entre admirar o globo de neve por fora em 360° (com opção de chacoalhar) e caminhar em 1ª pessoa pela vila natalina.',
                    'Q'
                  )}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0.5 rounded-lg transition-colors hover:bg-amber-200/[0.03]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BrassMedallionIcon tone={cameraMode === 'outside' ? 'crimson' : 'emerald'}>
                      {cameraMode === 'outside' ? (
                        <Globe className="h-4 w-4 text-amber-100" />
                      ) : (
                        <Home className="h-4 w-4 text-emerald-100" />
                      )}
                    </BrassMedallionIcon>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-amber-50">Visão da câmera</span>
                      <BrassKeyPlaque>Q</BrassKeyPlaque>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1 rounded-full border border-amber-300/35 bg-gradient-to-b from-[#1a110b]/90 to-[#08121a]/95 p-1 shrink-0 shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)]">
                    <button
                      type="button"
                      onClick={() => {
                        if (cameraMode !== 'outside') onToggleDomeView();
                      }}
                      className={`rounded-full transition-colors cursor-pointer ${
                        cameraMode === 'outside'
                          ? 'bg-gradient-to-b from-[#fef08a] via-[#d97706] to-[#78350f] p-[1px]'
                          : 'p-[1px]'
                      }`}
                    >
                      <span
                        className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                          cameraMode === 'outside'
                            ? 'bg-gradient-to-b from-[#9c1d25] to-[#4e0b10] text-amber-50 shadow-[inset_0_1px_2px_rgba(255,255,255,0.2)]'
                            : 'text-slate-300 hover:text-amber-100'
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>Fora</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (cameraMode !== 'firstPerson') onToggleDomeView();
                      }}
                      className={`rounded-full transition-colors cursor-pointer ${
                        cameraMode === 'firstPerson'
                          ? 'bg-gradient-to-b from-[#fde68a] via-[#10b981]/80 to-[#064e3b] p-[1px]'
                          : 'p-[1px]'
                      }`}
                    >
                      <span
                        className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                          cameraMode === 'firstPerson'
                            ? 'bg-gradient-to-b from-[#165e43] to-[#08291c] text-amber-50 shadow-[inset_0_1px_2px_rgba(255,255,255,0.2)]'
                            : 'text-slate-300 hover:text-amber-100'
                        }`}
                      >
                        <Home className="h-3.5 w-3.5" />
                        <span>Dentro</span>
                      </span>
                    </button>
                  </div>
                </div>

                {/* Fullscreen Mode */}
                <div
                  {...tipHandlers(
                    'Tela cheia',
                    'Expande a vila e o globo de neve para ocupar toda a tela do seu dispositivo com máxima imersão.',
                    'E'
                  )}
                  className="flex items-center justify-between gap-3 py-3 rounded-lg transition-colors hover:bg-amber-200/[0.03]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BrassMedallionIcon tone={isFullscreen ? 'emerald' : 'slate'}>
                      {isFullscreen ? (
                        <Minimize className="h-4 w-4 text-emerald-100" />
                      ) : (
                        <Maximize className="h-4 w-4 text-amber-200" />
                      )}
                    </BrassMedallionIcon>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-amber-50">Tela cheia</span>
                      <BrassKeyPlaque>E</BrassKeyPlaque>
                    </div>
                  </div>
                  <BrassSwitch
                    checked={isFullscreen}
                    label="Alternar tela cheia"
                    onToggle={onToggleFullscreen}
                  />
                </div>

                {/* Graphics Quality */}
                <div
                  {...tipHandlers(
                    'Qualidade gráfica',
                    `Médio prioriza fluidez e menor consumo de GPU; Alto ativa iluminação, reflexos e partículas completas. Recomendado para este aparelho: ${idealQualityLabel}.`
                  )}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 rounded-lg transition-colors hover:bg-amber-200/[0.03]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BrassMedallionIcon>
                      <Sparkles className="h-4 w-4 text-amber-200" />
                    </BrassMedallionIcon>
                    <span className="text-sm font-semibold text-amber-50">Qualidade gráfica</span>
                  </div>

                  <div className="grid grid-cols-2 gap-1 rounded-full border border-amber-300/35 bg-gradient-to-b from-[#1a110b]/90 to-[#08121a]/95 p-1 shrink-0 shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)]">
                    <button
                      type="button"
                      onClick={() => onChangeQualityMode('medium')}
                      className={`rounded-full transition-colors cursor-pointer ${
                        qualityMode === 'medium'
                          ? 'bg-gradient-to-b from-[#fef08a] via-[#d97706] to-[#78350f] p-[1px]'
                          : 'p-[1px]'
                      }`}
                    >
                      <span
                        className={`block rounded-full px-3.5 py-1 text-xs font-semibold whitespace-nowrap ${
                          qualityMode === 'medium'
                            ? 'bg-gradient-to-b from-[#1e4659] to-[#0a1d28] text-amber-100'
                            : 'text-slate-300 hover:text-amber-100'
                        }`}
                      >
                        Médio{recommendedQuality === 'medium' ? ' *' : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeQualityMode('high')}
                      className={`rounded-full transition-colors cursor-pointer ${
                        qualityMode === 'high'
                          ? 'bg-gradient-to-b from-[#fef08a] via-[#d97706] to-[#78350f] p-[1px]'
                          : 'p-[1px]'
                      }`}
                    >
                      <span
                        className={`block rounded-full px-3.5 py-1 text-xs font-semibold whitespace-nowrap ${
                          qualityMode === 'high'
                            ? 'bg-gradient-to-b from-[#1e4659] to-[#0a1d28] text-amber-100'
                            : 'text-slate-300 hover:text-amber-100'
                        }`}
                      >
                        Alto{recommendedQuality === 'high' ? ' *' : ''}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Screen / Camera Sensitivity */}
                <div
                  {...tipHandlers(
                    'Sensibilidade da tela',
                    'Ajusta a velocidade com que a câmera gira ao orbitar o globo por fora ou olhar ao redor dentro da vila.'
                  )}
                  className="flex flex-col gap-2.5 py-3 rounded-lg transition-colors hover:bg-amber-200/[0.03]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <BrassMedallionIcon>
                        <Gauge className="h-4 w-4 text-amber-200" />
                      </BrassMedallionIcon>
                      <label htmlFor="sensitivity-slider" className="text-sm font-semibold text-amber-50">
                        Sensibilidade da tela
                      </label>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {Math.abs(lookSensitivity - 1.0) > 0.01 && (
                        <button
                          type="button"
                          onClick={() => onChangeLookSensitivity(1.0)}
                          aria-label="Restaurar sensibilidade para 100%"
                          {...tipHandlers(
                            'Restaurar padrão',
                            'Volta a sensibilidade da câmera para 100%.'
                          )}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-amber-200/80 hover:bg-amber-300/15 hover:text-amber-100 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <span className="min-w-[3.2rem] rounded-[5px] border border-amber-300/45 bg-gradient-to-b from-[#332210] via-[#1c1207] to-[#100a03] px-2 py-0.5 text-center font-mono text-xs font-bold tabular-nums text-amber-100 shadow-[inset_0_1px_0_rgba(254,240,138,0.2)]">
                        {Math.round(lookSensitivity * 100)}%
                      </span>
                    </div>
                  </div>
                  <input
                    id="sensitivity-slider"
                    type="range"
                    min={0.25}
                    max={2.5}
                    step={0.05}
                    value={lookSensitivity}
                    onChange={(e) => onChangeLookSensitivity(parseFloat(e.target.value))}
                    aria-label="Sensibilidade da tela"
                    className="heirloom-slider touch-pan-y"
                  />
                </div>

                {/* Master Volume */}
                <div
                  {...tipHandlers(
                    'Volume geral',
                    'Define a altura de todos os sons da experiência: efeitos da roleta, sinos, bolas de neve e música ambiente.',
                    'M'
                  )}
                  className="flex flex-col gap-2.5 py-3 rounded-lg transition-colors hover:bg-amber-200/[0.03]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <BrassMedallionIcon tone={muted || volume <= 0.001 ? 'crimson' : 'slate'}>
                        {muted || volume <= 0.001 ? (
                          <VolumeX className="h-4 w-4 text-rose-200" />
                        ) : (
                          <Volume2 className="h-4 w-4 text-amber-200" />
                        )}
                      </BrassMedallionIcon>
                      <div className="flex items-center gap-2">
                        <label htmlFor="volume-slider" className="text-sm font-semibold text-amber-50">
                          Volume geral
                        </label>
                        <BrassKeyPlaque>M</BrassKeyPlaque>
                      </div>
                    </div>
                    <span className="min-w-[3.2rem] rounded-[5px] border border-amber-300/45 bg-gradient-to-b from-[#332210] via-[#1c1207] to-[#100a03] px-2 py-0.5 text-center font-mono text-xs font-bold tabular-nums text-amber-100 shadow-[inset_0_1px_0_rgba(254,240,138,0.2)]">
                      {muted ? '0%' : `${Math.round(volume * 100)}%`}
                    </span>
                  </div>
                  <input
                    id="volume-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
                    aria-label="Volume geral"
                    className="heirloom-slider touch-pan-y"
                  />
                </div>

                {/* Background Music */}
                <div
                  {...tipHandlers(
                    'Música natalina',
                    'Liga ou pausa apenas a trilha musical de inverno, mantendo ativos os efeitos sonoros da roleta e das interações.'
                  )}
                  className="flex items-center justify-between gap-4 py-3 last:pb-0.5 rounded-lg transition-colors hover:bg-amber-200/[0.03]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BrassMedallionIcon tone={musicMuted ? 'slate' : 'emerald'}>
                      {musicMuted ? (
                        <VolumeX className="h-4 w-4 text-slate-300" />
                      ) : (
                        <Music className="h-4 w-4 text-emerald-100" />
                      )}
                    </BrassMedallionIcon>
                    <span className="text-sm font-semibold text-amber-50">Música natalina</span>
                  </div>
                  <BrassSwitch
                    checked={!musicMuted}
                    label="Alternar música natalina"
                    onToggle={() => onToggleMusic(!musicMuted)}
                  />
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 2: PRÊMIOS                                                 */}
            {/* ============================================================== */}
            {activeTab === 'premios' && (
              <div className="space-y-3.5">
                {/* Add Prize Form */}
                <form
                  onSubmit={handleAdd}
                  {...tipHandlers(
                    'Adicionar prêmio',
                    'Escreva um novo prêmio ou prenda natalina e clique em Adicionar para incluir na roleta.'
                  )}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Novo prêmio..."
                    maxLength={60}
                    className="h-9.5 flex-1 rounded-full border border-amber-300/35 bg-gradient-to-b from-[#140e09]/95 to-[#09141c]/95 px-4 text-sm text-amber-50 placeholder:text-slate-400 shadow-[inset_0_2px_5px_rgba(0,0,0,0.65)] focus:border-amber-300/85 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newLabel.trim()}
                    className="rounded-full bg-gradient-to-b from-[#fef08a] via-[#d97706] to-[#78350f] p-[1.5px] shadow-[0_5px_14px_rgba(0,0,0,0.5)] transition-transform duration-150 hover:-translate-y-[0.5px] active:scale-[0.97] disabled:opacity-40 disabled:hover:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="relative flex h-8.5 items-center gap-1.5 overflow-hidden rounded-full border border-black/40 bg-gradient-to-b from-[#9c1d25] via-[#711218] to-[#42080c] px-4 text-xs sm:text-sm font-semibold text-amber-50">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-2 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/20 to-transparent"
                      />
                      <Plus className="relative z-[1] h-4 w-4 text-amber-200" />
                      <span className="relative z-[1]">Adicionar</span>
                    </span>
                  </button>
                </form>

                {/* Remove After Spin Toggle */}
                <div
                  {...tipHandlers(
                    'Remover após sorteado',
                    'Quando ativado, cada item sorteado sai automaticamente da roleta até restarem no mínimo 2 opções.'
                  )}
                  className="flex items-center justify-between gap-4 py-2 border-b border-amber-200/12 rounded-lg transition-colors hover:bg-amber-200/[0.03]"
                >
                  <span className="text-xs sm:text-sm text-slate-200">
                    Remover após sorteado
                  </span>
                  <BrassSwitch
                    checked={removeSortedItem}
                    label="Remover prêmio da roleta após sorteado"
                    onToggle={() => onToggleRemoveSortedItem(!removeSortedItem)}
                  />
                </div>

                {/* Clean Hairline-Divided Prize List */}
                <div className="max-h-56 overflow-y-auto divide-y divide-amber-200/10 pr-1">
                  {slices.map((slice, idx) => (
                    <div
                      key={slice.id}
                      className="flex items-center justify-between gap-3 py-2 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-6 shrink-0 font-mono text-xs font-semibold tabular-nums text-amber-200/80">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className="h-3 w-3 shrink-0 rounded-full ring-1 ring-amber-300/65 shadow-sm"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate font-medium text-amber-50">{slice.label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemove(slice.id)}
                        disabled={slices.length <= 2}
                        aria-label={`Remover ${slice.label}`}
                        {...tipHandlers(
                          slices.length <= 2 ? 'Limite mínimo' : 'Remover prêmio',
                          slices.length <= 2
                            ? 'A roleta precisa manter pelo menos 2 prêmios ativos.'
                            : `Remove "${slice.label}" da roleta.`
                        )}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-transparent text-slate-400 transition-colors hover:border-rose-400/45 hover:bg-rose-950/50 hover:text-rose-200 disabled:opacity-25 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Restore Defaults */}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={onRestoreDefaults}
                    {...tipHandlers(
                      'Restaurar padrão',
                      'Desfaz adições e remoções, trazendo de volta a lista original de prêmios da roleta.'
                    )}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-200/90 hover:text-amber-100 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restaurar padrão</span>
                  </button>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 3: CONTROLES                                               */}
            {/* ============================================================== */}
            {activeTab === 'controles' && (
              <div className="space-y-5">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200/90">
                      Dentro do domo (1ª pessoa)
                    </h3>
                    {cameraMode === 'firstPerson' && (
                      <span className="text-xs font-medium text-emerald-300">· Ativo</span>
                    )}
                  </div>
                  <div className="divide-y divide-amber-200/10">
                    {insideControls.map((item) => (
                      <div
                        key={item.label}
                        {...tipHandlers(item.label, item.desc, item.keys)}
                        className="flex items-center justify-between gap-4 py-2 text-xs sm:text-sm rounded transition-colors hover:bg-amber-200/[0.04]"
                      >
                        <span className="text-slate-200">{item.label}</span>
                        <BrassKeyPlaque>{item.keys}</BrassKeyPlaque>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-amber-200/12">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200/90">
                      Fora do domo (360°)
                    </h3>
                    {cameraMode === 'outside' && (
                      <span className="text-xs font-medium text-emerald-300">· Ativo</span>
                    )}
                  </div>
                  <div className="divide-y divide-amber-200/10">
                    {outsideControls.map((item) => (
                      <div
                        key={item.label}
                        {...tipHandlers(item.label, item.desc, item.keys)}
                        className="flex items-center justify-between gap-4 py-2 text-xs sm:text-sm rounded transition-colors hover:bg-amber-200/[0.04]"
                      >
                        <span className="text-slate-200">{item.label}</span>
                        <BrassKeyPlaque>{item.keys}</BrassKeyPlaque>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-amber-200/12">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-200/90">
                    Atalhos rápidos
                  </h3>
                  <div className="divide-y divide-amber-200/10">
                    {shortcutControls.map((item) => (
                      <div
                        key={item.label}
                        {...tipHandlers(item.label, item.desc, item.keys)}
                        className="flex items-center justify-between gap-4 py-2 text-xs sm:text-sm rounded transition-colors hover:bg-amber-200/[0.04]"
                      >
                        <span className="text-slate-200">{item.label}</span>
                        <BrassKeyPlaque>{item.keys}</BrassKeyPlaque>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Slim Walnut & Burnished-Brass Footer */}
          <div className="flex items-center justify-end border-t border-amber-200/15 bg-gradient-to-b from-[#0b131b]/75 to-[#160e08]/85 px-5 py-3 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              {...tipHandlers(
                'Voltar à cena',
                'Salva automaticamente todas as alterações feitas e fecha este menu.',
                'Esc'
              )}
              className="rounded-full bg-gradient-to-b from-[#fef08a] via-[#d97706] to-[#78350f] p-[1.5px] shadow-[0_6px_16px_rgba(0,0,0,0.58)] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-[1px] active:translate-y-[1px] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="relative flex h-8.5 items-center gap-2 overflow-hidden rounded-full border border-black/40 bg-gradient-to-b from-[#9c1d25] via-[#711218] to-[#42080c] px-5 text-xs sm:text-sm font-semibold text-amber-50 shadow-[inset_0_2px_4px_rgba(254,240,138,0.22),inset_0_-3px_6px_rgba(0,0,0,0.5)]">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/22 to-transparent"
                />
                <Check className="relative z-[1] h-4 w-4 text-amber-200" />
                <span className="relative z-[1]">Voltar à cena</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
