import * as THREE from 'three';

export const SNOW_GLOBE_RADIUS = 37.8;
export const SNOW_GLOBE_CENTER_Y = 6.2;
export const SNOW_GLOBE_SPHERE_R = 38.4;

export interface SnowGlobeRig {
  group: THREE.Group;
  glassDome: THREE.Mesh;
  setInsideView: (inside: boolean) => void;
  update: (elapsedSeconds: number) => void;
  dispose: () => void;
}

const GLASS_DOME_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalDir;

  void main() {
    vLocalDir = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const GLASS_DOME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uInside;
  uniform vec3 uKeyLightDir;
  uniform vec3 uRimLightDir;
  uniform sampler2D uFrostMap;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 dir = normalize(vLocalDir);
    vec3 V = normalize(cameraPosition - vWorldPos);
    if (dot(N, V) < 0.0) {
      N = -N;
    }
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float oneMinusNdotV = 1.0 - ndotv;

    // Rich ice-glass Fresnel
    float fresnelSoft = pow(max(oneMinusNdotV, 0.0001), 2.2);
    float fresnelRim = pow(max(oneMinusNdotV, 0.0001), 4.2);

    // Spherical lookup into rich freezing frost & crystal map
    float safeX = (abs(dir.x) < 0.0001 && abs(dir.z) < 0.0001) ? 0.0001 : dir.x;
    vec2 frostUv = vec2(
      atan(dir.z, safeX) * 0.15915494 + 0.5,
      asin(clamp(dir.y, -1.0, 1.0)) * 0.31830988 + 0.5
    );
    vec3 frostSample = texture2D(uFrostMap, frostUv).rgb;
    float crystalDendrites = frostSample.r;
    float microGrains      = frostSample.g;
    float frozenMist       = frostSample.b;

    // Protected clear viewport over the roulette wheel in front
    float frontView = max(0.0, dir.z);
    vec2 wheelEyeOffset = vec2(dir.x * 1.30, (dir.y - 0.22) * 1.20);
    float distFromWheel = length(wheelEyeOffset);
    float wheelHole = smoothstep(0.38, 0.78, distFromWheel);
    float wheelClearance = mix(1.0, wheelHole, frontView);
    float viewClarity = smoothstep(0.12, 0.78, oneMinusNdotV) * wheelClearance;

    // Genuinely freezing ice accumulation zones
    float lowerRime = smoothstep(7.2, -0.6, vWorldPos.y + (crystalDendrites - 0.5) * 3.5);
    float topCrown = smoothstep(0.48, 0.98, dir.y + (crystalDendrites - 0.5) * 0.25);
    float contourRim = smoothstep(0.18, 0.92, oneMinusNdotV);

    float rawIce = contourRim * 0.75 + lowerRime * 0.92 + topCrown * 0.65;
    float iceCrust = clamp(rawIce * (0.35 + 0.65 * frozenMist) * viewClarity, 0.0, 1.0);
    float needles = pow(max(crystalDendrites, 0.0001), 1.3) * smoothstep(0.08, 0.62, oneMinusNdotV) * wheelClearance * 0.82;

    // Sparkly sub-zero ice crystal shimmer
    float sparkHash = hash21(floor(frostUv * vec2(420.0, 210.0)));
    float isSpark = step(0.972, sparkHash);
    float sparkPulse = pow(max(0.5 + 0.5 * sin(uTime * 3.8 + sparkHash * 68.0 + ndotv * 14.0), 0.0001), 3.5);
    float iceSparkles = isSpark * sparkPulse * (iceCrust + needles) * 1.15;

    // Icy diffuse and sparkling specular highlights
    float keyDiffuse = max(0.0, dot(N, uKeyLightDir));
    vec3 frostDiffuse = vec3(0.90, 0.95, 1.0) * (0.60 + 0.40 * keyDiffuse);

    vec3 H1 = normalize(uKeyLightDir + V);
    float specKey = pow(max(dot(N, H1), 0.0001), 45.0) * 0.22;
    vec3 H2 = normalize(uRimLightDir + V);
    float specRim = pow(max(dot(N, H2), 0.0001), 35.0) * 0.16;

    // Deep sub-zero frosty palette
    vec3 subZeroGlass = vec3(0.52, 0.70, 0.86);
    vec3 thickFrostCol = vec3(0.92, 0.97, 1.0);
    vec3 crystalEdge = vec3(0.80, 0.92, 1.0);

    float alpha = 0.0;
    vec3 col = vec3(0.0);

    if (uInside > 0.5) {
      // Inside a sphere, V aligns closely with N (ndotv ~ 0.95-1.0 near spawn),
      // so interior frost and glass presence are driven by dome height, spherical dendrites, and cold sheen.
      float lowerRimeIn = smoothstep(10.5, -0.5, vWorldPos.y + (crystalDendrites - 0.5) * 4.5);
      float topCrownIn = smoothstep(0.28, 0.98, dir.y + (crystalDendrites - 0.5) * 0.30);
      float midVeinsIn = pow(max(crystalDendrites, 0.0001), 1.55) * (0.45 + 0.55 * frozenMist);

      float insideFrost = clamp(
        lowerRimeIn * (0.55 + 0.45 * crystalDendrites) +
        topCrownIn * (0.38 + 0.48 * frozenMist) +
        midVeinsIn * 0.42,
        0.0,
        1.0
      );

      // Subtle interior specular & curved dome sheen so the glass shell reads against the night sky
      float innerSpark = isSpark * sparkPulse * (0.35 + insideFrost * 0.95) * 0.75;
      float domeRibSheen = pow(max(0.0001, 1.0 - abs(dir.y - 0.38) * 1.9), 2.2) * 0.14;
      float insideSpec = (specKey * 0.75 + specRim * 0.85 + domeRibSheen + microGrains * 0.16);

      vec3 insideGlassCol = mix(vec3(0.68, 0.84, 0.96), vec3(0.92, 0.97, 1.0), insideFrost);
      col = insideGlassCol * (0.78 + 0.22 * keyDiffuse) + vec3(0.95, 0.99, 1.0) * (insideSpec + innerSpark);

      // Visible enough right from spawn to clearly feel the frozen glass dome, while keeping stars & aurora sharp
      alpha = clamp(
        0.045 +
        insideFrost * 0.24 +
        midVeinsIn * 0.14 +
        microGrains * 0.08 +
        fresnelSoft * 0.16 +
        insideSpec * 0.32 +
        innerSpark * 0.28,
        0.045,
        0.44
      );
    } else {
      col = subZeroGlass * (0.12 + 0.88 * fresnelSoft);
      col = mix(col, thickFrostCol * frostDiffuse, iceCrust);
      col += crystalEdge * needles * 0.55;
      col += vec3(0.96, 0.99, 1.0) * (specKey + specRim + iceSparkles);

      alpha = clamp(
        0.02 +
        fresnelSoft * 0.22 +
        fresnelRim * 0.28 +
        iceCrust * 0.52 +
        needles * 0.35 +
        (specKey + specRim) * 0.35,
        0.0,
        0.72
      );
    }

    // Softly dissolve glass fragments right against the camera lens during fly-through transitions
    float camSurfaceDist = length(cameraPosition - vWorldPos);
    alpha *= smoothstep(0.25, 1.85, camSurfaceDist);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createGlassFrostTexture(): THREE.DataTexture {
  const w = 512;
  const h = 256;
  const data = new Uint8Array(w * h * 4);

  const hash3 = (ix: number, iy: number, iz: number) => {
    let n = ix * 374761393 + iy * 668265263 + iz * 1274126177;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  };

  const noise3 = (x: number, y: number, z: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    let fx = x - ix;
    let fy = y - iy;
    let fz = z - iz;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    fz = fz * fz * (3 - 2 * fz);

    const n000 = hash3(ix, iy, iz);
    const n100 = hash3(ix + 1, iy, iz);
    const n010 = hash3(ix, iy + 1, iz);
    const n110 = hash3(ix + 1, iy + 1, iz);
    const n001 = hash3(ix, iy, iz + 1);
    const n101 = hash3(ix + 1, iy, iz + 1);
    const n011 = hash3(ix, iy + 1, iz + 1);
    const n111 = hash3(ix + 1, iy + 1, iz + 1);

    const nx00 = n000 + (n100 - n000) * fx;
    const nx10 = n010 + (n110 - n010) * fx;
    const nx01 = n001 + (n101 - n001) * fx;
    const nx11 = n011 + (n111 - n011) * fx;

    const nxy0 = nx00 + (nx10 - nx00) * fy;
    const nxy1 = nx01 + (nx11 - nx01) * fy;
    return nxy0 + (nxy1 - nxy0) * fz;
  };

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const phi = (v - 0.5) * Math.PI;
    const cosPhi = Math.cos(phi);
    const dy = Math.sin(phi);

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const theta = (u - 0.5) * Math.PI * 2;
      const dx = cosPhi * Math.cos(theta);
      const dz = cosPhi * Math.sin(theta);

      // Domain-warped ridged fractal frost crystals (feathery ice needles)
      let sx = dx * 8.6;
      let sy = dy * 8.6;
      let sz = dz * 8.6;
      const warpX = noise3(sx + 1.2, sy + 5.7, sz + 2.3);
      const warpY = noise3(sx + 7.4, sy + 1.9, sz + 8.1);
      const warpZ = noise3(sx + 3.8, sy + 4.2, sz + 6.5);
      sx += (warpX - 0.5) * 2.2;
      sy += (warpY - 0.5) * 2.2;
      sz += (warpZ - 0.5) * 2.2;

      let frostVeins = 0;
      let amp = 0.56;
      for (let o = 0; o < 3; o++) {
        const val = noise3(sx, sy, sz);
        const ridge = 1.0 - Math.abs(val * 2.0 - 1.0);
        frostVeins += Math.pow(ridge, 2.4) * amp;
        sx = sx * 2.18 + 1.6;
        sy = sy * 2.18 + 5.8;
        sz = sz * 2.18 + 3.4;
        amp *= 0.52;
      }

      // Fine powdery frost grain and micro-droplets
      const grainA = noise3(dx * 46.0, dy * 46.0, dz * 46.0);
      const grainB = noise3(dx * 92.0 + 3.7, dy * 92.0 + 1.9, dz * 92.0 + 6.3);
      const fineDust = Math.max(0, Math.min(1, (grainA * 0.6 + grainB * 0.4 - 0.40) / 0.36));

      // Fluffy condensation fog cloud
      const fogCloud =
        noise3(dx * 4.6, dy * 4.6, dz * 4.6) * 0.62 +
        noise3(dx * 13.2 + 2.1, dy * 13.2 + 4.9, dz * 13.2 + 7.5) * 0.38;

      const idx = (py * w + px) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(frostVeins * 255)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(fineDust * 255)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(fogCloud * 255)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createMahoganyTextures(
  maxAnisotropy: number,
  isLow: boolean
): {
  map: THREE.CanvasTexture;
} {
  const w = isLow ? 512 : 1024;
  const h = isLow ? 256 : 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const ctx = albedoCanvas.getContext('2d')!;

  // Smooth, warm natural satin walnut-mahogany wood base
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#441f12');
  baseGrad.addColorStop(0.24, '#562918');
  baseGrad.addColorStop(0.5, '#4b2314');
  baseGrad.addColorStop(0.76, '#3f1c0f');
  baseGrad.addColorStop(1.0, '#2d1209');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft, broad organic tone bands (no harsh knots or noisy dots)
  for (let b = 0; b < 14; b++) {
    const cy = ((b + 0.5) / 14) * h;
    const bandGrad = ctx.createLinearGradient(0, cy - 26, 0, cy + 26);
    const warm = b % 2 === 0 ? 'rgba(116, 58, 30, 0.14)' : 'rgba(26, 9, 4, 0.14)';
    bandGrad.addColorStop(0, 'rgba(0,0,0,0)');
    bandGrad.addColorStop(0.5, warm);
    bandGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(0, cy - 26, w, 52);
  }

  // Smooth continuous long-grain wood fibers (soft anti-aliased strokes, zero pixel pores)
  const veinCount = isLow ? 160 : 240;
  for (let i = 0; i < veinCount; i++) {
    const yBase = (i / veinCount) * h;
    const isDark = i % 3 === 0;
    const isWarm = i % 7 === 0;
    const alpha = 0.06 + ((i * 23) % 8) * 0.012;

    ctx.strokeStyle = isDark
      ? `rgba(24, 9, 4, ${alpha * 1.1})`
      : isWarm
        ? `rgba(132, 68, 36, ${alpha * 0.72})`
        : `rgba(88, 42, 22, ${alpha * 0.78})`;
    ctx.lineWidth = 1.2 + (i % 3) * 0.7;

    ctx.beginPath();
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= w; x += 24) {
      const wave =
        Math.sin((x / w) * Math.PI * 2 * 2 + i * 0.48) * 3.8 +
        Math.cos((x / w) * Math.PI * 2 * 4 + i * 0.95) * 1.2;
      ctx.lineTo(x, yBase + wave);
    }
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 2);
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  return { map };
}

function createFrontPlaqueTexture(maxAnisotropy: number): THREE.CanvasTexture {
  // Exact 2.86:1 aspect ratio matching arched nameplate bounding box (6.01 x 2.10)
  const w = 1024;
  const h = 358;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Luminous warm ivory-champagne enamel plate with soft antique gold edge vignette
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 45, w * 0.5, h * 0.5, w * 0.58);
  bg.addColorStop(0.0, '#fffbef');
  bg.addColorStop(0.58, '#fae6a8');
  bg.addColorStop(0.88, '#e3ba5c');
  bg.addColorStop(1.0, '#c89738');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Engraved inner arched filigree border matching the 3D arched nameplate contour
  const pad = 26;
  const sideShoulderY = 104;
  ctx.strokeStyle = 'rgba(58, 25, 4, 0.62)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(pad + 18, h - pad);
  ctx.lineTo(w - pad - 18, h - pad);
  ctx.quadraticCurveTo(w - pad, h - pad, w - pad, h - pad - 18);
  ctx.lineTo(w - pad, sideShoulderY);
  ctx.quadraticCurveTo(w - pad, 56, w * 0.5, pad);
  ctx.quadraticCurveTo(pad, 56, pad, sideShoulderY);
  ctx.lineTo(pad, h - pad - 18);
  ctx.quadraticCurveTo(pad, h - pad, pad + 18, h - pad);
  ctx.closePath();
  ctx.stroke();

  // Small gilded star-and-scroll crest centered under the upper arch peak
  ctx.save();
  ctx.translate(w * 0.5, 58);
  ctx.fillStyle = '#9a6210';
  ctx.strokeStyle = '#3c1a03';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 12 : 4.6;
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Delicate flanking scroll lines
  ctx.strokeStyle = 'rgba(74, 34, 6, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-78, 0);
  ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0);
  ctx.lineTo(78, 0);
  ctx.stroke();
  ctx.restore();

  // Bold, razor-sharp primary headline tuned for distant mipmap legibility
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '800 120px Georgia, "Times New Roman", serif';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#140701';
  ctx.lineWidth = 3.0;
  ctx.strokeText('FELIZ NATAL', w * 0.5, h * 0.45);
  ctx.fillStyle = '#140701';
  ctx.fillText('FELIZ NATAL', w * 0.5, h * 0.45);

  // Clean ornamental rule separating title and subtitle
  ctx.strokeStyle = 'rgba(66, 28, 4, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.20, h * 0.645);
  ctx.lineTo(w * 0.80, h * 0.645);
  ctx.stroke();

  // Thickened, high-contrast "PÓLO NORTE • VILA DA ROLETA" subtitle for effortless reading
  ctx.font = '800 38px Georgia, "Times New Roman", serif';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#200b01';
  ctx.lineWidth = 2.6;
  ctx.strokeText('✦  PÓLO NORTE • VILA DA ROLETA  ✦', w * 0.5, h * 0.785);
  ctx.fillStyle = '#260d02';
  ctx.fillText('✦  PÓLO NORTE • VILA DA ROLETA  ✦', w * 0.5, h * 0.785);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createSatinRibbonTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Rich crimson satin cross-gradient with subtly deeper woven selvedge edges
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, '#54030a');
  grad.addColorStop(0.08, '#920814');
  grad.addColorStop(0.24, '#c70f20');
  grad.addColorStop(0.5, '#e0162b');
  grad.addColorStop(0.76, '#c70f20');
  grad.addColorStop(0.92, '#920814');
  grad.addColorStop(1.0, '#54030a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Gold embroidered selvedge border lines along top & bottom edges
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, canvas.width, 3);
  ctx.fillRect(0, canvas.height - 3, canvas.width, 3);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 3, canvas.width, 1);
  ctx.fillRect(0, canvas.height - 4, canvas.width, 1);

  // Subtle longitudinal silk weave threads
  for (let y = 4; y < canvas.height - 4; y += 2) {
    const lum = (y * 17) % 11 === 0 ? 0.11 : 0.05;
    ctx.fillStyle = y % 4 === 0 ? `rgba(255, 200, 205, ${lum})` : `rgba(45, 0, 5, ${lum})`;
    ctx.fillRect(0, y, canvas.width, 1);
  }

  // Fine transverse weft sheen
  for (let x = 0; x < canvas.width; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255, 220, 225, 0.035)' : 'rgba(30, 0, 4, 0.03)';
    ctx.fillRect(x, 0, 1, canvas.height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

interface RibbonSample {
  center: THREE.Vector3;
  widthDir: THREE.Vector3;
  normalDir: THREE.Vector3;
  halfWidth: number;
  halfThick: number;
  cup?: number;
  pleat?: number;
}

/**
 * Generates a watertight, double-sided 3D ribbon mesh with rounded thickness edges,
 * optional longitudinal cupping/gather pleats, and optional V-notch swallowtail cut.
 */
function buildThickRibbonGeometry(
  samples: RibbonSample[],
  options: { closedLength?: boolean; vSegments?: number; endVNotch?: number } = {}
): THREE.BufferGeometry {
  const { closedLength = false, vSegments = 8, endVNotch = 0 } = options;
  const ringVerts = vSegments * 2 + 2; // top face (vSegments+1) + bottom face (vSegments+1)
  const sampleCount = samples.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tmpPos = new THREE.Vector3();
  const prevC = new THREE.Vector3();
  const nextC = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  for (let i = 0; i < sampleCount; i++) {
    const s = sampleCount > 1 ? i / (sampleCount - 1) : 0;
    const smp = samples[i];
    const cup = smp.cup ?? 0;
    const pleat = smp.pleat ?? 0;

    // Tangent direction for optional V-notch swallowtail cut near s = 1
    if (endVNotch > 0 && i > 0) {
      prevC.copy(samples[Math.max(0, i - 1)].center);
      nextC.copy(samples[Math.min(sampleCount - 1, i + 1)].center);
      tangent.subVectors(nextC, prevC).normalize();
    } else {
      tangent.set(0, -1, 0);
    }

    const pushVert = (uNorm: number, thicknessSign: number, uvV: number) => {
      // Smooth rounded capsule thickness taper right at the outer ribbon edges
      const edgeTaper = Math.sqrt(Math.max(0.08, 1.0 - uNorm * uNorm * 0.92));
      const cupOffset = cup * (uNorm * uNorm - 0.35);
      const pleatOffset = pleat * Math.cos(uNorm * Math.PI * 2.5);
      const normalOffset = thicknessSign * smp.halfThick * edgeTaper + cupOffset + pleatOffset;

      tmpPos
        .copy(smp.center)
        .addScaledVector(smp.widthDir, uNorm * smp.halfWidth)
        .addScaledVector(smp.normalDir, normalOffset);

      if (endVNotch > 0 && s > 0.35) {
        const notchFactor = Math.pow((s - 0.35) / 0.65, 1.55);
        const centerCut = 1.0 - Math.abs(uNorm);
        tmpPos.addScaledVector(tangent, -endVNotch * centerCut * notchFactor);
      }

      positions.push(tmpPos.x, tmpPos.y, tmpPos.z);
      uvs.push(s, uvV);
    };

    // Top strip: u from -1 to +1
    for (let j = 0; j <= vSegments; j++) {
      const t = j / vSegments;
      pushVert(-1 + 2 * t, +1, t);
    }
    // Bottom strip: u from +1 back to -1
    for (let j = 0; j <= vSegments; j++) {
      const t = j / vSegments;
      pushVert(1 - 2 * t, -1, 1 - t);
    }
  }

  const segTotal = closedLength ? sampleCount : sampleCount - 1;
  for (let i = 0; i < segTotal; i++) {
    const iNext = closedLength ? (i + 1) % sampleCount : i + 1;
    const rowA = i * ringVerts;
    const rowB = iNext * ringVerts;
    for (let j = 0; j < ringVerts; j++) {
      const jNext = (j + 1) % ringVerts;
      const a = rowA + j;
      const b = rowA + jNext;
      const c = rowB + j;
      const d = rowB + jNext;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  // Cap open ends so tails/loops have clean solid seams
  if (!closedLength && sampleCount >= 2) {
    const capEnd = (rowOffset: number, reverse: boolean) => {
      for (let j = 1; j <= vSegments; j++) {
        const tL = rowOffset + j - 1;
        const tR = rowOffset + j;
        const bR = rowOffset + (ringVerts - 1 - j);
        const bL = rowOffset + (ringVerts - j);
        if (reverse) {
          indices.push(tL, bL, tR);
          indices.push(tR, bL, bR);
        } else {
          indices.push(tL, tR, bL);
          indices.push(tR, bR, bL);
        }
      }
    };
    capEnd(0, false);
    capEnd((sampleCount - 1) * ringVerts, true);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the circular Snow Globe enclosure around the village:
 * - Cut-earth cross-section rim & bedrock strata where the terrain ends
 * - Tall sculpted high-gloss mahogany turned pedestal base matching classic heirloom proportions
 * - Crimson satin ribbon wrapped around the glass waist with a sculpted 3D bow & swallowtail tails
 * - Frosted ice collar & faceted ice rim crystals
 * - Curved frosted Fresnel crystal glass dome enclosing the entire map
 */
export function createSnowGlobeEnclosure(options: {
  groundHeightAt: (x: number, z: number) => number;
  walnutMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  maxAnisotropy: number;
  isLow: boolean;
  qualityTier?: 'medium' | 'high';
}): SnowGlobeRig {
  const { groundHeightAt, brassMat, maxAnisotropy } = options;
  const isLow = options.qualityTier ? options.qualityTier === 'medium' : options.isLow;

  const group = new THREE.Group();
  group.name = 'Globo_De_Neve';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const radialSegs = isLow ? 48 : 112;

  // 1. Cut-Earth Strata Wall where the Snow Map Ends (Snow Lip -> Frozen Soil -> Dark Bedrock)
  const buildCutStrataRing = (
    rTop: number,
    rBot: number,
    yTopFn: (x: number, z: number) => number,
    yBot: number,
    mat: THREE.Material
  ) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= radialSegs; i++) {
      const ang = (i / radialSegs) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const tx = cos * rTop;
      const tz = sin * rTop;
      const bx = cos * rBot;
      const bz = sin * rBot;
      pos.push(tx, yTopFn(tx, tz), tz);
      pos.push(bx, yBot, bz);
    }
    for (let i = 0; i < radialSegs; i++) {
      const a = i * 2;
      const b = (i + 1) * 2;
      idx.push(a, b, a + 1);
      idx.push(a + 1, b, b + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const snowEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xb7c9da,
    roughness: 0.9,
    metalness: 0.02,
  });
  const frozenSoilMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a20,
    roughness: 0.95,
    metalness: 0.02,
  });
  const bedrockMat = new THREE.MeshStandardMaterial({
    color: 0x1e242d,
    roughness: 0.9,
    metalness: 0.06,
  });
  materials.push(snowEdgeMat, frozenSoilMat, bedrockMat);

  buildCutStrataRing(
    SNOW_GLOBE_RADIUS,
    SNOW_GLOBE_RADIUS + 0.04,
    (x, z) => groundHeightAt(x, z),
    -0.24,
    snowEdgeMat
  );
  buildCutStrataRing(
    SNOW_GLOBE_RADIUS + 0.04,
    SNOW_GLOBE_RADIUS + 0.16,
    () => -0.24,
    -0.85,
    frozenSoilMat
  );
  buildCutStrataRing(
    SNOW_GLOBE_RADIUS + 0.16,
    SNOW_GLOBE_RADIUS + 0.24,
    () => -0.85,
    -1.8,
    bedrockMat
  );

  // 2. Slim Recessed Brass Inner Glass-Seating Bezel tucked cleanly under the snow/ice edge
  const collarProfile = [
    new THREE.Vector2(SNOW_GLOBE_RADIUS - 0.08, -0.45),
    new THREE.Vector2(SNOW_GLOBE_RADIUS - 0.02, 0.28),
    new THREE.Vector2(SNOW_GLOBE_RADIUS + 0.26, 0.34),
    new THREE.Vector2(SNOW_GLOBE_RADIUS + 0.36, 0.02),
    new THREE.Vector2(SNOW_GLOBE_RADIUS + 0.32, -0.45),
    new THREE.Vector2(SNOW_GLOBE_RADIUS - 0.08, -0.45),
  ];
  const collarGeo = new THREE.LatheGeometry(collarProfile, radialSegs);
  geometries.push(collarGeo);

  const collarMesh = new THREE.Mesh(collarGeo, brassMat);
  collarMesh.receiveShadow = true;
  group.add(collarMesh);

  // 2b. Frosted Ice Rim Ring & Faceted Perimeter Ice Crystals anchoring the frozen dome
  const iceRimMat = isLow
    ? new THREE.MeshStandardMaterial({
        color: 0xdbe6ef,
        emissive: 0x081a24,
        emissiveIntensity: 0.05,
        roughness: 0.55,
        metalness: 0.04,
        envMapIntensity: 0.45,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xdbe6ef,
        emissive: 0x081a24,
        emissiveIntensity: 0.05,
        roughness: 0.52,
        metalness: 0.04,
        clearcoat: 0.35,
        clearcoatRoughness: 0.35,
        envMapIntensity: 0.5,
      });
  materials.push(iceRimMat);

  const iceGasketGeo = new THREE.TorusGeometry(SNOW_GLOBE_RADIUS + 0.01, 0.2, 8, radialSegs);
  iceGasketGeo.rotateX(Math.PI / 2);
  geometries.push(iceGasketGeo);
  const iceGasketMesh = new THREE.Mesh(iceGasketGeo, iceRimMat);
  iceGasketMesh.position.y = 0.36;
  group.add(iceGasketMesh);

  const crystalCount = isLow ? 40 : 108;
  const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);
  geometries.push(crystalGeo);
  const crystalInst = new THREE.InstancedMesh(crystalGeo, iceRimMat, crystalCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < crystalCount; i++) {
    const ang = (i / crystalCount) * Math.PI * 2 + Math.sin(i * 2.1) * 0.015;
    const rad = SNOW_GLOBE_RADIUS - 0.16 + Math.sin(i * 3.7) * 0.12;
    const hScale = 0.65 + ((i * 29) % 10) * 0.11;
    const wScale = 0.45 + ((i * 17) % 7) * 0.07;
    dummy.position.set(Math.cos(ang) * rad, 0.26 + (i % 3) * 0.05, Math.sin(ang) * rad);
    dummy.rotation.set(
      Math.sin(i * 1.9) * 0.22,
      ang + (i % 5) * 0.4,
      Math.cos(i * 2.3) * 0.22
    );
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    crystalInst.setMatrixAt(i, dummy.matrix);
  }
  crystalInst.instanceMatrix.needsUpdate = true;
  crystalInst.computeBoundingSphere();
  group.add(crystalInst);

  // 3. Classic Satin Hand-Rubbed Walnut/Mahogany Pedestal Body (20% lower profile, zero specular sparkle)
  const mahoganyTextures = createMahoganyTextures(maxAnisotropy, isLow);
  const frontPlaqueTex = createFrontPlaqueTexture(maxAnisotropy);
  textures.push(mahoganyTextures.map, frontPlaqueTex);

  const satinMahoganyMat = new THREE.MeshStandardMaterial({
    map: mahoganyTextures.map,
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.02,
    envMapIntensity: 0.48,
  });

  const darkWalnutTrimMat = new THREE.MeshStandardMaterial({
    map: mahoganyTextures.map,
    color: 0x99624c,
    roughness: 0.60,
    metalness: 0.02,
    envMapIntensity: 0.42,
  });

  const recessedPanelMat = new THREE.MeshStandardMaterial({
    map: mahoganyTextures.map,
    color: 0x734432,
    roughness: 0.64,
    metalness: 0.02,
    envMapIntensity: 0.38,
  });

  const mapleInlayMat = new THREE.MeshStandardMaterial({
    color: 0xcfa16b,
    roughness: 0.52,
    metalness: 0.02,
    envMapIntensity: 0.45,
  });

  const plaqueFaceMat = new THREE.MeshStandardMaterial({
    map: frontPlaqueTex,
    emissive: 0xfff0c2,
    emissiveMap: frontPlaqueTex,
    emissiveIntensity: 0.36,
    roughness: 0.54,
    metalness: 0.12,
    envMapIntensity: 0.42,
  });

  materials.push(
    satinMahoganyMat,
    darkWalnutTrimMat,
    recessedPanelMat,
    mapleInlayMat,
    plaqueFaceMat
  );

  // Height scaled by 0.64 (-20% from previous 0.80x) anchored under the glass seating seam at y = -0.42
  const scaleWoodY = (oldY: number) => -0.42 + (oldY + 0.42) * 0.64;

  // Smooth drum profile helper (graceful curved entasis from base plinth up to collar)
  const DRUM_Y_BOT = scaleWoodY(-14.55);
  const DRUM_Y_TOP = scaleWoodY(-5.05);
  const drumRadiusAtY = (y: number) => {
    const t = THREE.MathUtils.clamp((y - DRUM_Y_BOT) / (DRUM_Y_TOP - DRUM_Y_BOT), 0, 1);
    return THREE.MathUtils.lerp(42.12, 40.76, t) + Math.sin(t * Math.PI) * 0.24;
  };

  const drumCurvePoints: THREE.Vector2[] = [];
  const drumCurveSteps = 12;
  for (let i = 0; i <= drumCurveSteps; i++) {
    const t = i / drumCurveSteps;
    const py = THREE.MathUtils.lerp(DRUM_Y_BOT, DRUM_Y_TOP, t);
    drumCurvePoints.push(new THREE.Vector2(drumRadiusAtY(py), py));
  }

  // Smooth curved woodworking profile helper (ovolo beads, scotia coves & plinth mouldings)
  const addArcCurve = (
    pts: THREE.Vector2[],
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    aStart: number,
    aEnd: number,
    steps: number
  ) => {
    for (let i = 0; i <= steps; i++) {
      const a = THREE.MathUtils.lerp(aStart, aEnd, i / steps);
      pts.push(new THREE.Vector2(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
    }
  };

  const pedestalProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, scaleWoodY(-18.85)),
    new THREE.Vector2(44.2, scaleWoodY(-18.85)),
    new THREE.Vector2(45.25, scaleWoodY(-18.62)),
    new THREE.Vector2(45.52, scaleWoodY(-18.22)),
    new THREE.Vector2(45.52, scaleWoodY(-17.42)),
  ];
  addArcCurve(pedestalProfile, 44.35, scaleWoodY(-17.42), 1.15, 0.58 * 0.64, 0, Math.PI * 0.45, 5);
  pedestalProfile.push(new THREE.Vector2(43.45, scaleWoodY(-16.65)));
  addArcCurve(pedestalProfile, 43.95, scaleWoodY(-16.22), 0.72, 0.42 * 0.64, -Math.PI * 0.55, Math.PI * 0.45, 5);
  pedestalProfile.push(new THREE.Vector2(42.72, scaleWoodY(-15.55)));
  addArcCurve(pedestalProfile, 42.32, scaleWoodY(-15.05), 0.55, 0.46 * 0.64, -Math.PI * 0.35, Math.PI * 0.45, 5);

  pedestalProfile.push(...drumCurvePoints);

  pedestalProfile.push(new THREE.Vector2(41.12, scaleWoodY(-4.88)));
  addArcCurve(pedestalProfile, 41.2, scaleWoodY(-4.48), 0.52, 0.38 * 0.64, -Math.PI * 0.45, Math.PI * 0.48, 5);
  addArcCurve(pedestalProfile, 41.12, scaleWoodY(-3.45), 0.74, 0.58 * 0.64, -Math.PI * 0.52, Math.PI * 0.52, 6);
  pedestalProfile.push(new THREE.Vector2(40.04, scaleWoodY(-2.5)));
  addArcCurve(pedestalProfile, 40.06, scaleWoodY(-1.62), 0.76, 0.56 * 0.64, -Math.PI * 0.48, Math.PI * 0.52, 6);
  pedestalProfile.push(
    new THREE.Vector2(39.04, scaleWoodY(-0.78)),
    new THREE.Vector2(38.34, -0.42),
    new THREE.Vector2(SNOW_GLOBE_RADIUS - 0.1, -0.42),
    new THREE.Vector2(0.0, -0.42)
  );

  const pedestalGeo = new THREE.LatheGeometry(pedestalProfile, isLow ? 64 : 128);
  geometries.push(pedestalGeo);

  const pedestalMesh = new THREE.Mesh(pedestalGeo, satinMahoganyMat);
  pedestalMesh.receiveShadow = !isLow;
  group.add(pedestalMesh);

  // Subtle honey-maple marquetry inlay rings along the turned plinth & drum edges
  const inlaySpecs = [
    { r: 40.94, tube: 0.055, y: scaleWoodY(-4.96) },
    { r: 42.26, tube: 0.055, y: scaleWoodY(-14.72) },
    { r: 43.48, tube: 0.055, y: scaleWoodY(-16.66) },
    { r: 45.52, tube: 0.06, y: scaleWoodY(-17.45) },
  ];
  for (const spec of inlaySpecs) {
    const ringGeo = new THREE.TorusGeometry(spec.r, spec.tube, 8, radialSegs);
    ringGeo.rotateX(Math.PI / 2);
    geometries.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, mapleInlayMat);
    ringMesh.position.y = spec.y;
    group.add(ringMesh);
  }

  // Turned antique-brass inlay trim rings accenting the stepped collar and plinth mouldings
  const brassTrimSpecs: Array<{ r: number; tube: number; y: number }> = [
    { r: 39.05, tube: 0.08, y: scaleWoodY(-0.78) },
    { r: 40.08, tube: 0.085, y: scaleWoodY(-2.5) },
    { r: 41.18, tube: 0.075, y: scaleWoodY(-4.18) },
    { r: 42.74, tube: 0.075, y: scaleWoodY(-15.52) },
    { r: 44.36, tube: 0.085, y: scaleWoodY(-16.92) },
  ];
  for (const spec of brassTrimSpecs) {
    const ringGeo = new THREE.TorusGeometry(spec.r, spec.tube, 8, radialSegs);
    ringGeo.rotateX(Math.PI / 2);
    geometries.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, brassMat);
    ringMesh.position.y = spec.y;
    group.add(ringMesh);
  }

  // Fine antique-brass beaded pearl trim nestled along the collar waist cove
  const beadCount = isLow ? 44 : 96;
  const beadGeo = new THREE.SphereGeometry(0.13, 8, 6);
  geometries.push(beadGeo);
  const beadInst = new THREE.InstancedMesh(beadGeo, brassMat, beadCount);
  const baseDummy = new THREE.Object3D();
  for (let i = 0; i < beadCount; i++) {
    const ang = (i / beadCount) * Math.PI * 2;
    baseDummy.position.set(Math.sin(ang) * 40.15, scaleWoodY(-2.5), Math.cos(ang) * 40.15);
    baseDummy.rotation.set(0, 0, 0);
    baseDummy.scale.set(1, 0.85, 1);
    baseDummy.updateMatrix();
    beadInst.setMatrixAt(i, baseDummy.matrix);
  }
  beadInst.instanceMatrix.needsUpdate = true;
  beadInst.computeBoundingSphere();
  group.add(beadInst);

  // 3b. Clean Turned Wood Pilasters & Framed Arched Panels (360° around the shorter drum)
  const baySlots = 16;
  const bayStep = (Math.PI * 2) / baySlots;
  const pilasterAngles: number[] = [];
  for (let i = 1; i <= baySlots - 2; i++) {
    // Skip i=0 (+0.196) and i=15 (-0.196) so pilasters frame the front satin bow & tails
    pilasterAngles.push((i + 0.5) * bayStep);
  }

  // Smooth turned wood column sized proportionally for the shorter drum
  const balusterProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -3.48 * 0.8),
    new THREE.Vector2(0.38, -3.48 * 0.8),
    new THREE.Vector2(0.4, -3.12 * 0.8),
    new THREE.Vector2(0.28, -2.75 * 0.8),
    new THREE.Vector2(0.32, -1.6 * 0.8),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.3, 1.8 * 0.8),
    new THREE.Vector2(0.25, 2.65 * 0.8),
    new THREE.Vector2(0.38, 3.15 * 0.8),
    new THREE.Vector2(0.4, 3.48 * 0.8),
    new THREE.Vector2(0.0, 3.48 * 0.8),
  ];
  const pilasterGeo = new THREE.LatheGeometry(balusterProfile, isLow ? 12 : 18);
  const brassCollarRingGeo = new THREE.TorusGeometry(0.31, 0.048, 8, 16);
  brassCollarRingGeo.rotateX(Math.PI / 2);
  geometries.push(pilasterGeo, brassCollarRingGeo);

  const pilasterInst = new THREE.InstancedMesh(pilasterGeo, darkWalnutTrimMat, pilasterAngles.length);
  const pilasterBrassInst = new THREE.InstancedMesh(brassCollarRingGeo, brassMat, pilasterAngles.length * 2);

  const yMid = (DRUM_Y_BOT + DRUM_Y_TOP) * 0.5;
  const rMid = drumRadiusAtY(yMid);
  const slopeTilt = Math.atan2(
    drumRadiusAtY(DRUM_Y_BOT + 0.32) - drumRadiusAtY(DRUM_Y_TOP - 0.32),
    DRUM_Y_TOP - DRUM_Y_BOT - 0.64
  );

  for (let i = 0; i < pilasterAngles.length; i++) {
    const phi = pilasterAngles[i];
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    baseDummy.position.set(sinP * (rMid + 0.04), yMid, cosP * (rMid + 0.04));
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.rotateX(-slopeTilt);
    baseDummy.scale.set(1.0, 1.0, 0.7);
    baseDummy.updateMatrix();
    pilasterInst.setMatrixAt(i, baseDummy.matrix);

    const rTop = drumRadiusAtY(DRUM_Y_TOP - 0.58);
    const rBot = drumRadiusAtY(DRUM_Y_BOT + 0.58);

    baseDummy.position.set(sinP * (rTop + 0.05), DRUM_Y_TOP - 0.58, cosP * (rTop + 0.05));
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.rotateX(-slopeTilt);
    baseDummy.scale.set(1.0, 1.0, 0.7);
    baseDummy.updateMatrix();
    pilasterBrassInst.setMatrixAt(i * 2, baseDummy.matrix);

    baseDummy.position.set(sinP * (rBot + 0.05), DRUM_Y_BOT + 0.58, cosP * (rBot + 0.05));
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.rotateX(-slopeTilt);
    baseDummy.scale.set(1.0, 1.0, 0.7);
    baseDummy.updateMatrix();
    pilasterBrassInst.setMatrixAt(i * 2 + 1, baseDummy.matrix);
  }
  pilasterInst.instanceMatrix.needsUpdate = true;
  pilasterBrassInst.instanceMatrix.needsUpdate = true;
  pilasterInst.computeBoundingSphere();
  pilasterBrassInst.computeBoundingSphere();
  group.add(pilasterInst, pilasterBrassInst);

  // Clean Beveled Satin Wood Panel Frames + Slim Maple Marquetry Border + Brass Rosettes
  const panelAngles: number[] = [];
  for (let k = 2; k <= baySlots - 2; k++) {
    panelAngles.push(k * bayStep);
  }

  const createRoundedArchShape = (halfW: number, halfH: number, rCorner: number) => {
    const s = new THREE.Shape();
    s.moveTo(-halfW + rCorner, -halfH);
    s.lineTo(halfW - rCorner, -halfH);
    s.quadraticCurveTo(halfW, -halfH, halfW, -halfH + rCorner);
    s.lineTo(halfW, halfH - rCorner * 1.45);
    s.quadraticCurveTo(halfW, halfH, 0, halfH + 0.25);
    s.quadraticCurveTo(-halfW, halfH, -halfW, halfH - rCorner * 1.45);
    s.lineTo(-halfW, -halfH + rCorner);
    s.quadraticCurveTo(-halfW, -halfH, -halfW + rCorner, -halfH);
    return s;
  };

  const outerPanelShape = createRoundedArchShape(3.55, 1.98, 0.52);
  const outerHolePath = createRoundedArchShape(2.96, 1.55, 0.36);
  outerPanelShape.holes.push(outerHolePath);
  const panelFrameGeo = new THREE.ExtrudeGeometry(outerPanelShape, {
    depth: 0.3,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  panelFrameGeo.translate(0, 0, -0.18);

  const mapleFrameShape = createRoundedArchShape(2.98, 1.57, 0.36);
  const mapleHolePath = createRoundedArchShape(2.8, 1.42, 0.3);
  mapleFrameShape.holes.push(mapleHolePath);
  const mapleBorderGeo = new THREE.ExtrudeGeometry(mapleFrameShape, {
    depth: 0.22,
    bevelEnabled: false,
  });
  mapleBorderGeo.translate(0, 0, -0.1);

  const innerPanelShape = createRoundedArchShape(2.82, 1.44, 0.3);
  const innerPanelGeo = new THREE.ExtrudeGeometry(innerPanelShape, {
    depth: 0.2,
    bevelEnabled: false,
  });
  innerPanelGeo.translate(0, 0, -0.12);

  const rosetteRingGeo = new THREE.TorusGeometry(0.64, 0.068, 8, 24);
  const rosetteCoreGeo = new THREE.OctahedronGeometry(0.29, 1);

  geometries.push(panelFrameGeo, mapleBorderGeo, innerPanelGeo, rosetteRingGeo, rosetteCoreGeo);

  const panelFrameInst = new THREE.InstancedMesh(panelFrameGeo, darkWalnutTrimMat, panelAngles.length);
  const mapleBorderInst = new THREE.InstancedMesh(mapleBorderGeo, mapleInlayMat, panelAngles.length);
  const innerPanelInst = new THREE.InstancedMesh(innerPanelGeo, recessedPanelMat, panelAngles.length);
  const rosetteRingInst = new THREE.InstancedMesh(rosetteRingGeo, brassMat, panelAngles.length);
  const rosetteCoreInst = new THREE.InstancedMesh(rosetteCoreGeo, brassMat, panelAngles.length);

  for (let i = 0; i < panelAngles.length; i++) {
    const phi = panelAngles[i];
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    baseDummy.position.set(sinP * (rMid + 0.04), yMid, cosP * (rMid + 0.04));
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.rotateX(-slopeTilt);
    baseDummy.scale.set(1.0, 1.0, 1.0);
    baseDummy.updateMatrix();
    panelFrameInst.setMatrixAt(i, baseDummy.matrix);
    mapleBorderInst.setMatrixAt(i, baseDummy.matrix);
    innerPanelInst.setMatrixAt(i, baseDummy.matrix);

    baseDummy.position.set(sinP * (rMid + 0.18), yMid, cosP * (rMid + 0.18));
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.rotateX(-slopeTilt);
    baseDummy.scale.set(1.0, 1.0, 0.58);
    baseDummy.updateMatrix();
    rosetteRingInst.setMatrixAt(i, baseDummy.matrix);

    baseDummy.position.set(sinP * (rMid + 0.21), yMid, cosP * (rMid + 0.21));
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.rotateX(-slopeTilt);
    baseDummy.rotateZ(Math.PI * 0.25);
    baseDummy.scale.set(1.0, 1.0, 0.48);
    baseDummy.updateMatrix();
    rosetteCoreInst.setMatrixAt(i, baseDummy.matrix);
  }
  panelFrameInst.instanceMatrix.needsUpdate = true;
  mapleBorderInst.instanceMatrix.needsUpdate = true;
  innerPanelInst.instanceMatrix.needsUpdate = true;
  rosetteRingInst.instanceMatrix.needsUpdate = true;
  rosetteCoreInst.instanceMatrix.needsUpdate = true;
  panelFrameInst.computeBoundingSphere();
  mapleBorderInst.computeBoundingSphere();
  innerPanelInst.computeBoundingSphere();
  rosetteRingInst.computeBoundingSphere();
  rosetteCoreInst.computeBoundingSphere();
  group.add(panelFrameInst, mapleBorderInst, innerPanelInst, rosetteRingInst, rosetteCoreInst);

  // Front Showcase Bay: Vertically Centered Wood Escutcheon, Stepped Brass Bezel & Arched Nameplate
  const plaqueGroup = new THREE.Group();
  // Compensate for the arch crest (+0.25 top vs 0 bottom) so top & bottom drum gaps match evenly
  const plaqueScale = 1.69;
  const yPlaque = (DRUM_Y_BOT + DRUM_Y_TOP) * 0.5 - 0.135 * plaqueScale;
  const rPlaque = drumRadiusAtY(yPlaque) - 0.14;
  plaqueGroup.position.set(0, yPlaque, rPlaque);
  plaqueGroup.rotation.set(-slopeTilt, 0, 0);
  plaqueGroup.scale.set(plaqueScale, plaqueScale, 1.25);

  const escutcheonShape = createRoundedArchShape(3.65, 1.32, 0.35);
  const escutcheonGeo = new THREE.ExtrudeGeometry(escutcheonShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  escutcheonGeo.translate(0, 0, -0.48);

  const escutcheonInlayShape = createRoundedArchShape(3.3, 1.12, 0.28);
  const escutcheonInlayHole = createRoundedArchShape(3.14, 1.0, 0.22);
  escutcheonInlayShape.holes.push(escutcheonInlayHole);
  const escutcheonInlayGeo = new THREE.ExtrudeGeometry(escutcheonInlayShape, {
    depth: 0.26,
    bevelEnabled: false,
  });
  escutcheonInlayGeo.translate(0, 0, -0.01);

  // Gleaming burnished-brass inner frame hugging the arched plate
  const brassBezelShape = createRoundedArchShape(3.15, 1.01, 0.22);
  const brassBezelHole = createRoundedArchShape(2.98, 0.9, 0.17);
  brassBezelShape.holes.push(brassBezelHole);
  const brassBezelGeo = new THREE.ExtrudeGeometry(brassBezelShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  brassBezelGeo.translate(0, 0, 0.18);

  // Matched arched ivory-gold enameled nameplate with normalized [0..1] UVs
  const plaqueArchShape = createRoundedArchShape(2.99, 0.91, 0.17);
  const plaquePlateGeo = new THREE.ExtrudeGeometry(plaqueArchShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  plaquePlateGeo.translate(0, 0, 0.19);
  plaquePlateGeo.computeBoundingBox();
  if (plaquePlateGeo.boundingBox) {
    const { min, max } = plaquePlateGeo.boundingBox;
    const spanX = Math.max(0.001, max.x - min.x);
    const spanY = Math.max(0.001, max.y - min.y);
    const posAttr = plaquePlateGeo.attributes.position;
    const uvAttr = plaquePlateGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      uvAttr.setXY(i, (posAttr.getX(i) - min.x) / spanX, (posAttr.getY(i) - min.y) / spanY);
    }
    uvAttr.needsUpdate = true;
  }

  const plaqueRivetGeo = new THREE.SphereGeometry(0.085, 12, 8);
  geometries.push(escutcheonGeo, escutcheonInlayGeo, brassBezelGeo, plaquePlateGeo, plaqueRivetGeo);

  const escutcheonMesh = new THREE.Mesh(escutcheonGeo, darkWalnutTrimMat);
  const escutcheonInlayMesh = new THREE.Mesh(escutcheonInlayGeo, mapleInlayMat);
  const brassBezelMesh = new THREE.Mesh(brassBezelGeo, brassMat);
  const plaquePlateMesh = new THREE.Mesh(plaquePlateGeo, [plaqueFaceMat, brassMat]);

  plaqueGroup.add(escutcheonMesh, escutcheonInlayMesh, brassBezelMesh, plaquePlateMesh);

  // 4 sculpted 3D brass dome rivets at corners
  const rivetCoords: Array<[number, number]> = [
    [-2.7, -0.71],
    [2.7, -0.71],
    [-2.7, 0.64],
    [2.7, 0.64],
  ];
  for (const [rx, ry] of rivetCoords) {
    const rivet = new THREE.Mesh(plaqueRivetGeo, brassMat);
    rivet.position.set(rx, ry, 0.315);
    rivet.scale.set(1, 1, 0.55);
    plaqueGroup.add(rivet);
  }

  group.add(plaqueGroup);

  // 3c. Twelve Smooth Turned Walnut & Brass-Collared Bun Feet supporting the shorter base plinth
  const footCount = 12;
  const bunFootProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.76 * 0.8),
    new THREE.Vector2(0.84, -0.76 * 0.8),
    new THREE.Vector2(1.22, -0.64 * 0.8),
    new THREE.Vector2(1.68, -0.34 * 0.8),
    new THREE.Vector2(1.74, -0.02 * 0.8),
    new THREE.Vector2(1.5, 0.28 * 0.8),
    new THREE.Vector2(1.12, 0.48 * 0.8),
    new THREE.Vector2(1.2, 0.58 * 0.8),
    new THREE.Vector2(0.0, 0.58 * 0.8),
  ];
  const bunFootGeo = new THREE.LatheGeometry(bunFootProfile, isLow ? 16 : 24);
  const footFerruleGeo = new THREE.CylinderGeometry(1.12, 1.22, 0.208, 16);
  const footShoeGeo = new THREE.CylinderGeometry(0.92, 0.86, 0.112, 16);
  geometries.push(bunFootGeo, footFerruleGeo, footShoeGeo);

  const bunFootInst = new THREE.InstancedMesh(bunFootGeo, darkWalnutTrimMat, footCount);
  const footFerruleInst = new THREE.InstancedMesh(footFerruleGeo, brassMat, footCount);
  const footShoeInst = new THREE.InstancedMesh(footShoeGeo, brassMat, footCount);
  for (let i = 0; i < footCount; i++) {
    const phi = ((i + 0.5) / footCount) * Math.PI * 2;
    const fx = Math.sin(phi) * 42.65;
    const fz = Math.cos(phi) * 42.65;

    baseDummy.position.set(fx, scaleWoodY(-19.48), fz);
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.scale.set(1.06, 1.0, 1.06);
    baseDummy.updateMatrix();
    bunFootInst.setMatrixAt(i, baseDummy.matrix);

    baseDummy.position.set(fx, scaleWoodY(-18.88), fz);
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.scale.set(1.0, 1.0, 1.0);
    baseDummy.updateMatrix();
    footFerruleInst.setMatrixAt(i, baseDummy.matrix);

    baseDummy.position.set(fx, scaleWoodY(-20.36), fz);
    baseDummy.rotation.set(0, phi, 0);
    baseDummy.scale.set(1.0, 1.0, 1.0);
    baseDummy.updateMatrix();
    footShoeInst.setMatrixAt(i, baseDummy.matrix);
  }
  bunFootInst.instanceMatrix.needsUpdate = true;
  footFerruleInst.instanceMatrix.needsUpdate = true;
  footShoeInst.instanceMatrix.needsUpdate = true;
  bunFootInst.computeBoundingSphere();
  footFerruleInst.computeBoundingSphere();
  footShoeInst.computeBoundingSphere();
  group.add(bunFootInst, footFerruleInst, footShoeInst);

  // 4. Crimson Satin Ribbon Band, Central Knot, Sculpted 3D Bow Loops & Swallowtail Tails
  const ribbonGroup = new THREE.Group();
  ribbonGroup.name = 'Fita_Laco_Cetim';
  group.add(ribbonGroup);

  const satinTex = createSatinRibbonTexture(maxAnisotropy);
  textures.push(satinTex);
  const satinMat = isLow
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: satinTex,
        emissive: 0x290207,
        emissiveIntensity: 0.28,
        roughness: 0.26,
        metalness: 0.1,
        envMapIntensity: 1.2,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: satinTex,
        emissive: 0x290207,
        emissiveIntensity: 0.28,
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.35,
        clearcoatRoughness: 0.22,
        sheen: 1.0,
        sheenRoughness: 0.25,
        sheenColor: new THREE.Color(0xff7e8b),
        envMapIntensity: 1.25,
        side: THREE.DoubleSide,
      });
  materials.push(satinMat);

  // Helper: glass sphere radius at height y
  const glassRadiusAtY = (y: number) =>
    Math.sqrt(
      Math.max(1, SNOW_GLOBE_SPHERE_R * SNOW_GLOBE_SPHERE_R - (y - SNOW_GLOBE_CENTER_Y) ** 2)
    );

  // 4a. 360-degree Satin Ribbon Band hugging the lower curve of the glass dome
  const bandSegs = isLow ? 84 : 128;
  const bandSamples: RibbonSample[] = [];
  const upAxis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < bandSegs; i++) {
    const phi = (i / bandSegs) * Math.PI * 2; // phi = 0 is +Z front center
    const frontEase = 0.5 * (1 - Math.cos(phi)); // 0 at front knot, 1 at back
    const yCenter = 0.12 + 2.35 * Math.pow(frontEase, 0.72);
    const pinchFront = Math.exp(-Math.pow(Math.sin(phi * 0.5) / 0.14, 2));
    const rGlass = glassRadiusAtY(yCenter);
    const rBand = Math.max(rGlass + 0.26, 38.35) + pinchFront * 0.85;

    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const center = new THREE.Vector3(sinP * rBand, yCenter, cosP * rBand);
    const radialOut = new THREE.Vector3(sinP, 0, cosP);

    // Follow glass sphere slope cleanly
    const slopeVec = new THREE.Vector3(
      sinP * ((yCenter - SNOW_GLOBE_CENTER_Y) / SNOW_GLOBE_SPHERE_R),
      rGlass / SNOW_GLOBE_SPHERE_R,
      cosP * ((yCenter - SNOW_GLOBE_CENTER_Y) / SNOW_GLOBE_SPHERE_R)
    ).normalize();
    const widthDir = slopeVec.clone().lerp(upAxis, 0.22).normalize();
    const normalDir = radialOut
      .clone()
      .addScaledVector(widthDir, -radialOut.dot(widthDir))
      .normalize();

    bandSamples.push({
      center,
      widthDir,
      normalDir,
      halfWidth: 1.38 - pinchFront * 0.65,
      halfThick: 0.09,
      cup: 0.08 + pinchFront * 0.16,
      pleat: pinchFront * 0.12,
    });
  }
  const bandGeo = buildThickRibbonGeometry(bandSamples, { closedLength: true, vSegments: 6 });
  geometries.push(bandGeo);
  const bandMesh = new THREE.Mesh(bandGeo, satinMat);
  ribbonGroup.add(bandMesh);

  // 4b. Sculpted Central Gathered Knot (+Z)
  const knotGeo = new THREE.SphereGeometry(1.45, 24, 18);
  const kPos = knotGeo.attributes.position;
  for (let i = 0; i < kPos.count; i++) {
    let x = kPos.getX(i);
    let y = kPos.getY(i);
    let z = kPos.getZ(i);
    const ny = y / 1.45;
    const nx = x / 1.45;
    // Softly pinched vertical hourglass gather with horizontal satin fold creases
    const pinchX = 1.18 - 0.18 * Math.exp(-ny * ny * 3.5);
    const foldCrease = 1.0 + 0.08 * Math.cos(ny * Math.PI * 3.0) * Math.max(0, z / 1.45);
    x *= pinchX;
    y *= 0.92;
    z *= 0.88 * foldCrease * (1.0 - 0.14 * nx * nx);
    kPos.setXYZ(i, x, y, z);
  }
  knotGeo.computeVertexNormals();
  geometries.push(knotGeo);

  const knotMesh = new THREE.Mesh(knotGeo, satinMat);
  knotMesh.position.set(0, -0.35, 40.35);
  ribbonGroup.add(knotMesh);

  // Ornate Gold Brooch & Ruby Gemstone Medallion centered on the bow knot
  const broochGeo = new THREE.TorusGeometry(0.52, 0.08, 12, 24);
  const broochGemGeo = new THREE.OctahedronGeometry(0.26, 1);
  geometries.push(broochGeo, broochGemGeo);
  const broochMesh = new THREE.Mesh(broochGeo, brassMat);
  broochMesh.position.set(0, -0.35, 41.68);
  ribbonGroup.add(broochMesh);
  const broochGemMesh = new THREE.Mesh(broochGemGeo, satinMat);
  broochGemMesh.position.set(0, -0.35, 41.72);
  ribbonGroup.add(broochGemMesh);

  // Helper: map cylindrical (theta, y, r) around globe center to 3D world vector
  const cylToVec = (theta: number, y: number, r: number) =>
    new THREE.Vector3(Math.sin(theta) * r, y, Math.cos(theta) * r);

  // 4c. Two Sculpted 3D Bow Loops (left & right) with realistic hollow satin fold
  for (const side of [-1, 1] as const) {
    const loopPoints = [
      cylToVec(0.015 * side, -0.05, 40.35),
      cylToVec(0.095 * side, 1.95, 41.95),
      cylToVec(0.225 * side, 2.55, 41.85),
      cylToVec(0.285 * side, 0.25, 41.75),
      cylToVec(0.225 * side, -1.95, 42.35),
      cylToVec(0.095 * side, -1.65, 41.75),
      cylToVec(0.015 * side, -0.65, 40.35),
    ];
    const loopCurve = new THREE.CatmullRomCurve3(loopPoints, false, 'centripetal', 0.5);
    const loopSteps = isLow ? 42 : 64;
    const loopSamples: RibbonSample[] = [];

    for (let i = 0; i <= loopSteps; i++) {
      const t = i / loopSteps;
      const center = loopCurve.getPoint(t);
      const tangent = loopCurve.getTangent(t).normalize();

      // Radial outward vector from the pedestal axis
      const radialOut = new THREE.Vector3(center.x, 0, center.z).normalize();
      // Tilt width gently upward along top arch so viewer sees lush broad satin surface
      const archBias = Math.cos(t * Math.PI); // +1 at top emerge, -1 at bottom return
      const rawWidth = radialOut
        .clone()
        .addScaledVector(upAxis, 0.34 * archBias + 0.14)
        .normalize();

      // Ensure zero twist & strict orthogonality with curve tangent
      const widthDir = rawWidth
        .clone()
        .addScaledVector(tangent, -rawWidth.dot(tangent))
        .normalize();
      const normalDir = new THREE.Vector3()
        .crossVectors(tangent, widthDir)
        .multiplyScalar(side)
        .normalize();

      const swell = Math.sin(Math.PI * t);
      const halfWidth = 0.58 + 1.55 * Math.pow(swell, 0.72);
      const gatherPinch = Math.pow(1.0 - swell, 1.8);

      loopSamples.push({
        center,
        widthDir,
        normalDir,
        halfWidth,
        halfThick: 0.085,
        cup: 0.18 * swell,
        pleat: 0.16 * gatherPinch,
      });
    }

    const loopGeo = buildThickRibbonGeometry(loopSamples, { closedLength: false, vSegments: 8 });
    geometries.push(loopGeo);
    const loopMesh = new THREE.Mesh(loopGeo, satinMat);
    ribbonGroup.add(loopMesh);
  }

  // 4d. Two Flowing Swallowtail Tails draping gracefully over the shorter wooden drum
  for (const side of [-1, 1] as const) {
    const tailPoints = [
      cylToVec(0.022 * side, -0.76, 40.65),
      cylToVec(0.075 * side, -1.78, 42.15),
      cylToVec(0.145 * side, -3.51, 41.85),
      cylToVec(0.205 * side, -5.81, 42.35),
      cylToVec(0.255 * side, -8.12, 42.85),
      cylToVec(0.295 * side, -9.96, 43.15),
    ];
    const tailCurve = new THREE.CatmullRomCurve3(tailPoints, false, 'centripetal', 0.5);
    const tailSteps = isLow ? 34 : 52;
    const tailSamples: RibbonSample[] = [];

    for (let i = 0; i <= tailSteps; i++) {
      const t = i / tailSteps;
      const center = tailCurve.getPoint(t);
      const tangent = tailCurve.getTangent(t).normalize();
      const radialOut = new THREE.Vector3(center.x, 0, center.z).normalize();

      // Ribbon width wraps tangentially around the curved mahogany drum
      const rawWidth = new THREE.Vector3().crossVectors(upAxis, radialOut).normalize();
      const widthDir = rawWidth
        .clone()
        .addScaledVector(tangent, -rawWidth.dot(tangent))
        .normalize();
      const normalDir = new THREE.Vector3().crossVectors(widthDir, tangent).normalize();
      if (normalDir.dot(radialOut) < 0) {
        normalDir.negate();
      }

      const halfWidth = 0.72 + 1.85 * Math.pow(t, 0.85);
      const gatherPinch = Math.pow(1.0 - t, 2.2);

      tailSamples.push({
        center,
        widthDir,
        normalDir,
        halfWidth,
        halfThick: 0.08,
        cup: 0.14 * Math.sin(Math.PI * t),
        pleat: 0.18 * gatherPinch,
      });
    }

    const tailGeo = buildThickRibbonGeometry(tailSamples, {
      closedLength: false,
      vSegments: 8,
      endVNotch: 1.88,
    });
    geometries.push(tailGeo);
    const tailMesh = new THREE.Mesh(tailGeo, satinMat);
    ribbonGroup.add(tailMesh);
  }

  // 5. Curved Frosted Crystal Glass Dome (single-side rendering eliminates 2x overdraw)
  const frostTex = createGlassFrostTexture();
  textures.push(frostTex);

  const thetaMax = Math.acos((-0.38 - SNOW_GLOBE_CENTER_Y) / SNOW_GLOBE_SPHERE_R);
  const glassGeo = new THREE.SphereGeometry(
    SNOW_GLOBE_SPHERE_R,
    isLow ? 36 : 72,
    isLow ? 22 : 48,
    0,
    Math.PI * 2,
    0,
    thetaMax
  );
  geometries.push(glassGeo);

  const glassMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInside: { value: 0 },
      uKeyLightDir: { value: new THREE.Vector3(16.5, 12.0, -14.5).normalize() },
      uRimLightDir: { value: new THREE.Vector3(-8.0, 6.5, -9.0).normalize() },
      uFrostMap: { value: frostTex },
    },
    vertexShader: GLASS_DOME_VERT,
    fragmentShader: GLASS_DOME_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
    fog: false,
  });
  materials.push(glassMat);

  const glassDome = new THREE.Mesh(glassGeo, glassMat);
  glassDome.name = 'Domo_De_Vidro';
  glassDome.position.set(0, SNOW_GLOBE_CENTER_Y, 0);
  glassDome.renderOrder = 20;
  glassDome.frustumCulled = false;
  glassDome.castShadow = false;
  glassDome.receiveShadow = false;
  group.add(glassDome);

  return {
    group,
    glassDome,
    setInsideView: (inside: boolean) => {
      glassDome.visible = true;
      glassMat.side = inside ? THREE.BackSide : THREE.FrontSide;
      glassMat.uniforms.uInside.value = inside ? 1.0 : 0.0;
    },
    update: (elapsedSeconds: number) => {
      glassMat.uniforms.uTime.value = elapsedSeconds;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
