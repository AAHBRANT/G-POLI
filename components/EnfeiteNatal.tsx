'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';

/**
 * Enfeite de Natal da Início (27/11/2026): bola de vidro vinho pendurada no card de destaque,
 * balançando como pêndulo amortecido, e neve caindo na tela toda por 5 s ao abrir a página.
 * Os flocos já em queda terminam a descida e somem só perto do fim da tela.
 * Respeita "reduzir movimento" do sistema (sem neve e bola parada).
 *
 * Cópia do componente do G-SST (AHBT-SST: src/components/dashboard/EnfeiteNatal.tsx).
 * Mesmo componente nos 4 sistemas (G-SST, G-QUALI, Comunicados, G-POLI): cada um chama
 * <BolaNatal /> dentro de um elemento com position:relative e <NeveNatal /> uma vez na página.
 * A checagem do período é feita depois de montar (sem divergência de hidratação no Next.js).
 *
 * Desempenho (60 fps): a bola é dividida em duas camadas de conteúdo estático (fio/tampa que giram
 * e a esfera que só se desloca), então cada quadro muda apenas `transform` — nada é repintado, o
 * compositor da GPU faz o trabalho. A neve desenha sprites pré-renderizados (sombra e desfoque já
 * "assados"), sem gradiente nem shadowBlur por quadro, e usa delta time para não acelerar em telas
 * de 120 Hz nem travar quando o navegador perde quadros.
 */

const PERIODO_NEVE_MS = 5000;
const MAX_FLOCOS = 240;
const PIVO_X = 45;
const PIVO_Y = 4;
const RAIO_PENDULO = 100; // distância do alfinete ao centro da esfera (viewBox)

/**
 * Período de Natal: de 1º/12 até 26/12 (decisão do usuário, 30/11/2026), pelo relógio do usuário. Assim o código pode
 * ir para o ar antes e a decoração aparece e some sozinha. `?natal=1` força ligar (teste local).
 */
export function epocaDeNatal(agora = new Date()) {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('natal') === '1') return true;
  const mes = agora.getMonth(); // 0 = janeiro, 11 = dezembro
  return mes === 11 && agora.getDate() <= 26;
}

function reduzirMovimento() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const camadaBase = {
  position: 'absolute',
  width: 90,
  height: 150,
  flex: 'none',
  willChange: 'transform',
  pointerEvents: 'none',
  filter: 'drop-shadow(0 14px 10px rgba(0,0,0,.28))',
} as const;

type PropsBola = {
  /** distância do alfinete à borda de cima do elemento pai (px; negativo sobe) */
  topo?: number;
  /** distância do eixo da bola à borda direita do elemento pai (px) */
  direita?: number;
  /** cor do ambiente refletida na lateral do vidro (ex.: a cor do card onde ela está) */
  reflexo?: string;
  /** 5 tons do vidro, do brilho à borda (padrão: vermelho natalino) */
  vidro?: [string, string, string, string, string];
  /** cor da contraluz na borda de baixo */
  contraluz?: string;
};

// Vermelho natalino (decisão do usuário, 30/11/2026: bola vermelha em todos os sistemas). Não é o
// vinho da marca — é a cor clássica do enfeite, só na decoração temporária.
const VIDRO_VINHO: [string, string, string, string, string] = ['#ffb4a8', '#ff3b30', '#c8102e', '#8b0000', '#300000'];

/** Liga só no período de Natal, decidido no navegador depois de montar. */
const semAssinatura = () => () => {};

/** No servidor (Next.js) e na hidratação vale false; no navegador, o período real. */
function useEpocaDeNatal() {
  return useSyncExternalStore(semAssinatura, () => epocaDeNatal(), () => false);
}

export function BolaNatal(props: PropsBola) {
  const ativo = useEpocaDeNatal();
  return ativo ? <BolaNatalAnimada {...props} /> : null;
}

function BolaNatalAnimada({ topo = -2, direita = 123, reflexo = '#3fbf8f', vidro = VIDRO_VINHO, contraluz = '#ff6b5e' }: PropsBola) {
  const posicao = { top: topo, right: direita - 45 };
  const hasteRef = useRef<HTMLDivElement>(null);
  const esferaRef = useRef<HTMLDivElement>(null);
  const impulso = useRef({ amp: 14, t0: 0 });

  useEffect(() => {
    impulso.current.t0 = performance.now(); // entra na tela já balançando
    if (reduzirMovimento()) return;
    const omega = (2 * Math.PI) / 1.9;
    const tau = 3.2;
    const rad = Math.PI / 180;
    let raf = 0;
    const frame = (agora: number) => {
      const { amp, t0 } = impulso.current;
      const t = (agora - t0) / 1000;
      const s = agora / 1000;
      const ang = amp * Math.exp(-t / tau) * Math.sin(omega * t) + 1.4 * Math.sin(s * 1.1) + 0.5 * Math.sin(s * 2.3);
      // haste (fio + tampa) gira no alfinete
      if (hasteRef.current) hasteRef.current.style.transform = `rotate(${ang.toFixed(3)}deg)`;
      // a esfera só acompanha o arco: luz e reflexos ficam parados como na vida real
      const dx = -RAIO_PENDULO * Math.sin(ang * rad);
      const dy = RAIO_PENDULO * Math.cos(ang * rad) - RAIO_PENDULO;
      if (esferaRef.current) esferaRef.current.style.transform = `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const empurrar = (amp: number) => {
    const agora = performance.now();
    if (amp < 10 && agora - impulso.current.t0 < 2500) return;
    impulso.current = { amp, t0: agora };
  };

  return (
    <>
      <span
        aria-hidden="true"
        style={{
          position: 'absolute', top: topo - 3, right: direita - 5, width: 10, height: 10, borderRadius: '50%', zIndex: 7,
          flex: 'none', pointerEvents: 'none',
          background: 'radial-gradient(circle at 35% 30%,#fff7d6,#e5b84a 45%,#8a6414 100%)',
          boxShadow: '0 1px 2px rgba(0,0,0,.4)',
        }}
      />

      {/* Camada 1: fio, argola e tampa (gira no alfinete) */}
      <div ref={hasteRef} aria-hidden="true" style={{ ...camadaBase, ...posicao, zIndex: 5, transformOrigin: `${PIVO_X}px ${PIVO_Y}px` }}>
        <svg viewBox="0 0 90 150" width="90" height="150" style={{ overflow: 'visible', display: 'block' }}>
          <defs>
            <linearGradient id="natal-ouro" x1="0" x2="1">
              <stop offset="0" stopColor="#6e4b0c" />
              <stop offset=".18" stopColor="#d9a93c" />
              <stop offset=".32" stopColor="#fff1b8" />
              <stop offset=".45" stopColor="#c8952a" />
              <stop offset=".62" stopColor="#8a6414" />
              <stop offset=".78" stopColor="#e8c25e" />
              <stop offset="1" stopColor="#5a3c08" />
            </linearGradient>
            <linearGradient id="natal-ouroV" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".35" />
              <stop offset="1" stopColor="#000" stopOpacity=".25" />
            </linearGradient>
          </defs>
          <path d="M45 4 C44 20 46 36 45 52" stroke="#c9a24a" strokeWidth="1.1" fill="none" />
          <path d="M45 4 C44 20 46 36 45 52" stroke="#fff3c4" strokeWidth=".4" fill="none" opacity=".7" />
          <ellipse cx="45" cy="58" rx="4.2" ry="5" fill="none" stroke="url(#natal-ouro)" strokeWidth="1.8" />
          <rect x="36" y="62" width="18" height="10" rx="2" fill="url(#natal-ouro)" />
          <rect x="36" y="62" width="18" height="10" rx="2" fill="url(#natal-ouroV)" />
          <g stroke="#5a3c08" strokeWidth=".5" opacity=".55">
            {[39, 42, 45, 48, 51].map((x) => (
              <line key={x} x1={x} y1="63" x2={x} y2="71" />
            ))}
          </g>
          <path d="M35 71.5 h20 l-1.5 3 h-17z" fill="url(#natal-ouro)" />
        </svg>
      </div>

      {/* Camada 2: esfera de vidro (só translada; brilho fica fixo em relação à luz) */}
      <div ref={esferaRef} aria-hidden="true" style={{ ...camadaBase, ...posicao, zIndex: 6 }}>
        <svg viewBox="0 0 90 150" width="90" height="150" style={{ overflow: 'visible', display: 'block' }}>
          <defs>
            <radialGradient id="natal-vidro" cx="36%" cy="30%" r="75%">
              <stop offset="0" stopColor={vidro[0]} />
              <stop offset=".12" stopColor={vidro[1]} />
              <stop offset=".45" stopColor={vidro[2]} />
              <stop offset=".78" stopColor={vidro[3]} />
              <stop offset="1" stopColor={vidro[4]} />
            </radialGradient>
            <radialGradient id="natal-verde" cx="85%" cy="70%" r="55%">
              <stop offset="0" stopColor={reflexo} stopOpacity=".45" />
              <stop offset="1" stopColor={reflexo} stopOpacity="0" />
            </radialGradient>
            <radialGradient id="natal-contraluz" cx="60%" cy="92%" r="40%">
              <stop offset="0" stopColor={contraluz} stopOpacity=".55" />
              <stop offset="1" stopColor={contraluz} stopOpacity="0" />
            </radialGradient>
            <filter id="natal-purpurina" x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="1.8" numOctaves={1} seed={7} result="n" />
              <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 .85  0 0 0 0 .7  0 0 0 9 -6.2" />
            </filter>
            <filter id="natal-suave"><feGaussianBlur stdDeviation="1.6" /></filter>
            <filter id="natal-suave2"><feGaussianBlur stdDeviation="3" /></filter>
            <clipPath id="natal-esfera"><circle cx="45" cy="104" r="34" /></clipPath>
          </defs>
          <circle
            cx="45" cy="104" r="34" fill="url(#natal-vidro)"
            style={{ pointerEvents: 'auto', cursor: 'pointer' }}
            onMouseEnter={() => empurrar(8)}
            onClick={(e) => {
              e.preventDefault(); // a bola pode estar dentro de um link (card clicável)
              e.stopPropagation();
              empurrar(14);
            }}
          />
          <g clipPath="url(#natal-esfera)" style={{ pointerEvents: 'none' }}>
            <circle cx="45" cy="104" r="34" fill="url(#natal-verde)" />
            <circle cx="45" cy="104" r="34" fill="url(#natal-contraluz)" />
            <rect x="11" y="70" width="68" height="68" filter="url(#natal-purpurina)" opacity=".22" />
            <ellipse cx="45" cy="72" rx="13" ry="5" fill={vidro[4]} opacity=".55" filter="url(#natal-suave)" />
            <path d="M24 86 q5 -9 15 -11 l2 8 q-8 2 -12 9z" fill="#fff" opacity=".55" filter="url(#natal-suave)" />
            <path d="M42 74 q7 0 12 3 l-3 7 q-4 -2 -8 -2z" fill="#fff" opacity=".35" filter="url(#natal-suave)" />
            <ellipse cx="32" cy="90" rx="7" ry="4.5" fill="#fff" opacity=".9" filter="url(#natal-suave)" transform="rotate(-35 32 90)" />
            <circle cx="30" cy="88" r="1.8" fill="#fff" />
            <path d="M14 112 q31 16 62 0" stroke="#fff" strokeWidth="2" fill="none" opacity=".12" filter="url(#natal-suave)" />
            <circle cx="45" cy="104" r="34" fill="none" stroke={vidro[4]} strokeWidth="5" opacity=".35" filter="url(#natal-suave2)" />
          </g>
          <circle cx="45" cy="104" r="33.6" fill="none" stroke={contraluz} strokeWidth=".5" opacity=".35" style={{ pointerEvents: 'none' }} />
        </svg>
      </div>
    </>
  );
}

/* ============================== Neve ============================== */

type Floco = {
  x: number; y: number; tam: number; vy: number; vx: number;
  ph: number; sw: number; rot: number; vr: number; tipo: 0 | 1 | 2; a: number;
};

const SPRITE = 64; // px do sprite de referência; cada floco é desenhado escalado

/** Pré-renderiza os 3 tipos de floco (ponto nítido, ponto desfocado, cristal) com a sombra embutida. */
function criarSprites(): HTMLCanvasElement[] {
  const fazer = (desenhar: (c: CanvasRenderingContext2D, m: number) => void) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = SPRITE;
    const c = cv.getContext('2d')!;
    c.shadowColor = 'rgba(60,70,120,.55)';
    c.shadowBlur = 5;
    desenhar(c, SPRITE / 2);
    return cv;
  };
  const ponto = (raioRel: number) => (c: CanvasRenderingContext2D, m: number) => {
    const r = m * raioRel;
    const g = c.createRadialGradient(m, m, 0, m, m, r);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(m, m, r, 0, Math.PI * 2); c.fill();
  };
  const cristal = (c: CanvasRenderingContext2D, m: number) => {
    c.translate(m, m);
    c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.lineCap = 'round';
    const L = m * 0.72;
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -L);
      c.moveTo(0, -L * 0.55); c.lineTo(-L * 0.25, -L * 0.75);
      c.moveTo(0, -L * 0.55); c.lineTo(L * 0.25, -L * 0.75);
      c.stroke();
    }
  };
  return [fazer(ponto(0.6)), fazer(ponto(0.85)), fazer(cristal)];
}

export function NeveNatal() {
  const ativo = useEpocaDeNatal();
  return ativo ? <NeveNatalAnimada /> : null;
}

function NeveNatalAnimada() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (reduzirMovimento()) return;
    const cv = canvasRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const sprites = criarSprites();

    let W = 0, H = 0, dpr = 1;
    const redimensionar = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = cv.width = Math.round(window.innerWidth * dpr);
      H = cv.height = Math.round(window.innerHeight * dpr);
    };
    redimensionar();
    window.addEventListener('resize', redimensionar);

    const novo = (doTopo: boolean): Floco => {
      const z = Math.random(); // 0 = longe, 1 = perto
      const tipo: 0 | 1 | 2 = z > 0.72 ? 2 : z < 0.25 ? 1 : 0;
      const raio = (1.4 + z * 4.6) * dpr;
      return {
        x: Math.random() * W, y: doTopo ? -20 * dpr : Math.random() * H * 0.9,
        tam: raio * (tipo === 2 ? 5.3 : tipo === 1 ? 4.2 : 4),
        vy: (1.4 + z * 2.8) * dpr, vx: (Math.random() - 0.5) * 0.6 * dpr,
        ph: Math.random() * 6.28, sw: 0.6 + Math.random() * 1.2, rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 0.02, tipo, a: 0.55 + z * 0.45,
      };
    };

    const flocos: Floco[] = Array.from({ length: 110 }, () => novo(false));
    let inicio = 0;
    let anterior = 0;
    let raf = 0;
    const loop = (agora: number) => {
      const dt = Math.min((agora - anterior) / 16.667, 3); // 1 = um quadro a 60 Hz
      anterior = agora;
      const emitindo = agora - inicio < PERIODO_NEVE_MS;
      if (emitindo) for (let i = 0; i < Math.round(5 * dt) && flocos.length < MAX_FLOCOS; i++) flocos.push(novo(true));

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const faixaSumico = H * 0.22;
      let vivos = 0;
      for (let i = 0; i < flocos.length; i++) {
        const f = flocos[i];
        f.ph += 0.02 * dt;
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(f.ph) * f.sw * 0.35 * dpr) * dt;
        f.rot += f.vr * dt;
        if (f.y >= H) continue;
        flocos[vivos++] = f;
        const alfa = f.a * Math.min(1, (H - f.y) / faixaSumico);
        if (alfa <= 0.01) continue;
        ctx.globalAlpha = alfa;
        const meio = f.tam / 2;
        if (f.tipo === 2) {
          const c = Math.cos(f.rot), s = Math.sin(f.rot);
          ctx.setTransform(c, s, -s, c, f.x, f.y);
          ctx.drawImage(sprites[2], -meio, -meio, f.tam, f.tam);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        } else {
          ctx.drawImage(sprites[f.tipo], f.x - meio, f.y - meio, f.tam, f.tam);
        }
      }
      flocos.length = vivos;
      ctx.globalAlpha = 1;
      if (emitindo || vivos) raf = requestAnimationFrame(loop);
      else ctx.clearRect(0, 0, W, H);
    };
    // começa quando a página terminou o trabalho pesado do carregamento (sem disputar quadros
    // com a renderização dos cards); no máximo 1,2 s depois de abrir
    const comecar = () => {
      inicio = anterior = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const ocioso = window.requestIdleCallback
      ? window.requestIdleCallback(comecar, { timeout: 1200 })
      : window.setTimeout(comecar, 300);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(ocioso);
      else window.clearTimeout(ocioso);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', redimensionar);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 1000 }}
    />
  );
}
