import * as THREE from 'three';
import type { SharedSceneMaterials } from './roletaCharacters';

export const TELESCOPE_VILLAGE_POS = { x: -6.4, z: 15.2 };
export const B612_PLANET_POS = new THREE.Vector3(122, 82, -74);
export const TELESCOPE_MAX_YAW_OFFSET = 0.22; // ~ ±12.6° restricted horizontal range
export const TELESCOPE_MAX_PITCH_OFFSET = 0.15; // ~ ±8.6° restricted vertical range
export const TELESCOPE_MIN_ZOOM = 4.0;
export const TELESCOPE_MAX_ZOOM = 16.0;
export const TELESCOPE_DEFAULT_ZOOM = 8.0;

export interface TelescopeZoomFxRig {
  group: THREE.Group;
  update: (dt: number, pulse: number, direction: number, teleBlend: number) => void;
  dispose: () => void;
}

export function createTelescopeZoomFxRig(): TelescopeZoomFxRig {
  const group = new THREE.Group();
  group.name = 'Luneta_Zoom_Warp_FX';
  group.visible = false;

  // Soft glowing circular bokeh texture
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(254, 240, 138, 0.85)');
    grad.addColorStop(0.7, 'rgba(125, 211, 252, 0.35)');
    grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const count = 40;
  const positions = new Float32Array(count * 3);
  const angles = new Float32Array(count);
  const radii = new Float32Array(count);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.21;
    const r = 0.22 + (i % 5) * 0.055;
    const z = -0.35 - (i / count) * 1.15;
    angles[i] = a;
    radii[i] = r;
    speeds[i] = 0.85 + (i % 4) * 0.28;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = Math.sin(a) * r;
    positions[i * 3 + 2] = z;
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);

  const mat = new THREE.PointsMaterial({
    map: tex,
    color: 0xfef9c3,
    size: 0.048,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });

  const points = new THREE.Points(geo, mat);
  points.renderOrder = 60;
  points.frustumCulled = false;
  group.add(points);

  let spinPhase = 0;

  return {
    group,
    update: (dt: number, pulse: number, direction: number, teleBlend: number) => {
      const strength = pulse * teleBlend;
      if (strength <= 0.01) {
        group.visible = false;
        mat.opacity = 0;
        return;
      }
      group.visible = true;
      mat.opacity = Math.min(0.85, strength * 0.9);
      mat.size = 0.038 + strength * 0.026;

      spinPhase += dt * (direction >= 0 ? 1.1 : -1.1) * (0.6 + strength * 1.4);
      const travel = dt * (direction >= 0 ? 1.85 : -1.85) * (0.5 + strength * 1.6);

      for (let i = 0; i < count; i++) {
        let z = positions[i * 3 + 2] + travel * speeds[i];
        if (z > -0.32) z = -1.5;
        if (z < -1.5) z = -0.32;

        // Subtle radial expansion near the camera lens for authentic warp parallax
        const depthT = (z + 1.5) / 1.18; // 0 far -> 1 near eye
        const r = radii[i] * (0.72 + depthT * 0.58);
        const a = angles[i] + spinPhase * 0.45;
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = Math.sin(a) * r;
        positions[i * 3 + 2] = z;
      }
      posAttr.needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

export interface LittlePrinceDialoguePair {
  prince: string;
  rose: string;
}

export const LITTLE_PRINCE_DIALOGUES: LittlePrinceDialoguePair[] = [
  {
    prince: 'Olha lá embaixo, Rosa! Um globo de neve cheio de luzes e renas!',
    rose: 'Bonito, sim... mas nenhuma estrela daquele céu tem meus quatro espinhos!',
  },
  {
    prince: 'Acho que alguém lá da vila está nos olhando pelo telescópio agora!',
    rose: 'Então ajeite esse cachecol dourado! Quero estar radiante para a visita.',
  },
  {
    prince: 'Já varri nossos três vulcões hoje e tirei todos os brotos de baobá.',
    rose: 'Ótimo! Só não esqueça minha redoma de vidro... faz um friozinho espacial!',
  },
  {
    prince: 'Foi o tempo que dediquei a você que fez você tão importante no universo.',
    rose: 'Você fala bonito olhando pras estrelas... mas ainda quero minha água fresca!',
  },
  {
    prince: 'No Natal, cada estrelinha parece um guizo dourado rindo no espaço.',
    rose: 'E o meu perfume supera até os biscoitos de gengibre daquela vila, não é?',
  },
  {
    prince: 'O essencial é invisível aos olhos... mas dá pra sentir daqui de cima!',
    rose: 'Feliz Natal, viajante da luneta! Cuide bem do seu pequeno planeta azul.',
  },
  {
    prince: 'Em um planeta tão pequenino, basta puxar a cadeira para ver o pôr do sol quando quiser!',
    rose: 'E eu fico ainda mais deslumbrante na luz alaranjada e dourada do entardecer!',
  },
  {
    prince: 'Desenhei um carneirinho dentro da caixa... mas prometo que ele tem focinheira!',
    rose: 'Acho bom mesmo! Minhas pétalas aveludadas não são almoço de carneiro nenhum!',
  },
  {
    prince: 'A raposa me ensinou que a gente só conhece bem as coisas que cativa.',
    rose: 'E você me cativou, príncipe... por isso sou única entre todas as rosas do cosmos.',
  },
  {
    prince: 'Se alguém ama uma flor única entre milhões de estrelas, isso basta para ser feliz.',
    rose: 'Viu só? Eu disse que valia a pena regar minhas raízes todos os dias!',
  },
  {
    prince: 'As estrelas são todas iluminadas para que cada um possa um dia achar a sua.',
    rose: 'A minha estrela é esta aqui, bem pertinho de você... mesmo com todo esse vento!',
  },
  {
    prince: 'Os adultos são tão estranhos com seus números... enquanto a vila lá só quer brincar na neve!',
    rose: 'Eles deveriam parar de contar moedas e aprender a contemplar o perfume das flores.',
  },
  {
    prince: 'Veja os aldeões jogando bolas de neve e rindo perto da fogueira! Parecem tão felizes.',
    rose: 'Uma fogueira cósmica seria uma delícia... meus espinhos estão até tremendo de frio!',
  },
  {
    prince: 'Nunca se deve ouvir as queixas das flores... basta respirar o perfume e contemplá-las.',
    rose: 'Queixas?! Eu só exijo o carinho digno da flor mais orgulhosa de toda a galáxia!',
  },
  {
    prince: 'Mesmo se eu viajar por mil mundos, sempre vou voltar para o meu asteroide e para você.',
    rose: 'Eu sei, meu príncipe... agora me cubra com a redoma antes que a brisa natalina me despenteie!',
  },
  {
    prince: 'Ouço o sino da roleta ressoando através das estrelas... é noite de Natal lá embaixo!',
    rose: 'Que todos na vila encontrem amor e paz. E você, não se esqueça de me desejar Feliz Natal!',
  },
  {
    prince: 'Não tenha medo dos tigres, Rosa! Não há tigres no meu asteroide.',
    rose: 'Não temo os tigres nem suas garras! Tenho meus quatro espinhos para me defender.',
  },
  {
    prince: 'Mas você tem horror a correntes de ar... vou colocar o biombo de veludo!',
    rose: 'Horror a correntes de ar? Ora, para uma flor tão delicada, é pura precaução!',
  },
  {
    prince: 'Um rei me ofereceu um reino inteiro, mas não tinha flores nem canções natalinas.',
    rose: 'Fez muito bem em recusar! Um rei de verdade reina no coração, não em tronos vazios.',
  },
  {
    prince: 'Conheci um acendedor de lampiões que acendia e apagava sua estrela todo minuto.',
    rose: 'Pelo menos esse trabalhava para iluminar o caminho dos outros... acho isso nobre.',
  },
  {
    prince: 'O que torna o deserto tão belo é saber que ele esconde um poço em algum lugar.',
    rose: 'E o que torna o céu infinito tão doce é saber que estou aqui perfumando sua noite!',
  },
  {
    prince: 'As sementes de baobá dormem invisíveis... até que alguém acorda e cuida do solo!',
    rose: 'E as sementes de carinho também! Regue-as todo dia com um sorriso carinhoso.',
  },
  {
    prince: 'Todas as estrelas parecem quinhentos milhões de pequenos guizos rindo no infinito.',
    rose: 'E o seu riso, principezinho, é o som mais bonito de todo este Natal!',
  },
  {
    prince: 'Prometo que nunca vou deixar você sozinha no frio do espaço, minha Rosa.',
    rose: 'E eu prometo florir a cada manhã só para ver você sorrir, meu pequeno príncipe.',
  },
];

export interface ObservatoryTelescopeRig {
  group: THREE.Group;
  pickTargets: THREE.Object3D[];
  opticalTubeGroup: THREE.Group;
  eyepieceAnchor: THREE.Object3D;
  yawPivot: THREE.Group;
  altitudePivot: THREE.Group;
  setAimAngles: (worldYaw: number, worldPitch: number) => void;
  setHighlight: (highlighted: boolean, elapsed: number) => void;
  dispose: () => void;
}

export interface LittlePrincePlanetRig {
  group: THREE.Group;
  resetDialogue: () => void;
  update: (dt: number, elapsed: number, telescopeActive: boolean) => void;
  dispose: () => void;
}

export function createObservatoryTelescope(
  sharedMats: SharedSceneMaterials,
  isLow = false
): ObservatoryTelescopeRig {
  const group = new THREE.Group();
  group.name = 'Telescopio_Observatorio';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Dedicated rich observatory materials
  const navyEnamelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f2744,
      roughness: 0.28,
      metalness: 0.45,
    })
  );
  const lensGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.48,
      roughness: 0.08,
      metalness: 0.85,
    })
  );
  const rubberCupMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.86,
      metalness: 0.05,
    })
  );
  const highlightBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a83e,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.14,
      roughness: 0.22,
      metalness: 0.94,
    })
  );
  const stonePlinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.86,
      metalness: 0.08,
    })
  );

  // 1. Stone & Walnut Observation Plinth (grounded flush at y = 0)
  const plinthStoneGeo = trackGeo(new THREE.CylinderGeometry(0.95, 1.06, 0.16, 16));
  const plinthStone = new THREE.Mesh(plinthStoneGeo, stonePlinthMat);
  plinthStone.position.y = 0.08;
  plinthStone.receiveShadow = true;
  if (!isLow) plinthStone.castShadow = true;
  group.add(plinthStone);

  const plinthWoodGeo = trackGeo(new THREE.CylinderGeometry(0.84, 0.88, 0.07, 16));
  const plinthWood = new THREE.Mesh(plinthWoodGeo, sharedMats.walnut);
  plinthWood.position.y = 0.19;
  plinthWood.receiveShadow = true;
  group.add(plinthWood);

  // Subtle snow rim dusting around plinth base
  const snowRimGeo = trackGeo(new THREE.TorusGeometry(0.98, 0.085, 8, 20));
  snowRimGeo.rotateX(Math.PI / 2);
  const snowRim = new THREE.Mesh(snowRimGeo, sharedMats.snow);
  snowRim.position.y = 0.045;
  snowRim.scale.set(1, 0.55, 1);
  group.add(snowRim);

  // 2. Mahogany Tripod Legs & Brass Ferrules
  const tripodTopY = 1.24;
  const legSpreadR = 0.58;
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.022, 1.18, 10));
  const ferruleGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.02, 0.11, 10));
  const footGeo = trackGeo(new THREE.SphereGeometry(0.03, 8, 8));

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + 0.35;
    const footX = Math.cos(angle) * legSpreadR;
    const footZ = Math.sin(angle) * legSpreadR;
    const footY = 0.22;

    const dx = -footX * 0.84;
    const dy = tripodTopY - footY;
    const dz = -footZ * 0.84;
    const legMid = new THREE.Vector3(
      footX + dx * 0.5,
      footY + dy * 0.5,
      footZ + dz * 0.5
    );

    const legPivot = new THREE.Group();
    legPivot.position.copy(legMid);
    legPivot.lookAt(footX * 0.16, tripodTopY, footZ * 0.16);
    legPivot.rotateX(Math.PI / 2);

    const legMesh = new THREE.Mesh(legGeo, sharedMats.walnut);
    if (!isLow) legMesh.castShadow = true;
    legPivot.add(legMesh);

    const ferrule = new THREE.Mesh(ferruleGeo, highlightBrassMat);
    ferrule.position.y = -0.52;
    legPivot.add(ferrule);

    group.add(legPivot);

    const footMesh = new THREE.Mesh(footGeo, highlightBrassMat);
    footMesh.position.set(footX, footY, footZ);
    group.add(footMesh);
  }

  // Central spreader ring & brass tripod hub
  const spreaderGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.016, 8, 16));
  spreaderGeo.rotateX(Math.PI / 2);
  const spreader = new THREE.Mesh(spreaderGeo, highlightBrassMat);
  spreader.position.y = 0.72;
  group.add(spreader);

  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 14));
  const hubMesh = new THREE.Mesh(hubGeo, highlightBrassMat);
  hubMesh.position.y = tripodTopY;
  group.add(hubMesh);

  // 3. Rotating Azimuth Fork Mount & Altitude Pivot
  const yawPivot = new THREE.Group();
  yawPivot.position.set(0, tripodTopY + 0.06, 0);
  group.add(yawPivot);

  const yokeBaseGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.095, 0.08, 14));
  const yokeBase = new THREE.Mesh(yokeBaseGeo, highlightBrassMat);
  yokeBase.position.y = 0.04;
  yawPivot.add(yokeBase);

  const yokeArmGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.22, 0.068));
  const leftArm = new THREE.Mesh(yokeArmGeo, highlightBrassMat);
  leftArm.position.set(-0.105, 0.16, 0);
  yawPivot.add(leftArm);

  const rightArm = new THREE.Mesh(yokeArmGeo, highlightBrassMat);
  rightArm.position.set(0.105, 0.16, 0);
  yawPivot.add(rightArm);

  // Altitude trunnion pivot (optical axis aims down -Z!)
  const altitudePivot = new THREE.Group();
  altitudePivot.position.set(0, 0.25, 0);
  yawPivot.add(altitudePivot);

  // Brass cradle trunnion axle
  const axleGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.26, 12));
  axleGeo.rotateZ(Math.PI / 2);
  const axle = new THREE.Mesh(axleGeo, highlightBrassMat);
  altitudePivot.add(axle);

  // 4. Composite Optical Tube Group (aimed along -Z, eyepiece at +Z)
  const opticalTubeGroup = new THREE.Group();
  altitudePivot.add(opticalTubeGroup);

  // Brass cradle ring around barrel center
  const cradleRingGeo = trackGeo(new THREE.CylinderGeometry(0.092, 0.092, 0.14, 18));
  cradleRingGeo.rotateX(Math.PI / 2);
  const cradleRing = new THREE.Mesh(cradleRingGeo, highlightBrassMat);
  opticalTubeGroup.add(cradleRing);

  // Deep midnight-blue enameled main tube
  const mainTubeGeo = trackGeo(new THREE.CylinderGeometry(0.078, 0.072, 0.88, 18));
  mainTubeGeo.rotateX(Math.PI / 2);
  const mainTube = new THREE.Mesh(mainTubeGeo, navyEnamelMat);
  mainTube.position.z = -0.14;
  if (!isLow) mainTube.castShadow = true;
  opticalTubeGroup.add(mainTube);

  // Front brass dew shield & objective lens
  const dewShieldGeo = trackGeo(new THREE.CylinderGeometry(0.092, 0.082, 0.24, 18));
  dewShieldGeo.rotateX(Math.PI / 2);
  const dewShield = new THREE.Mesh(dewShieldGeo, highlightBrassMat);
  dewShield.position.z = -0.66;
  opticalTubeGroup.add(dewShield);

  const objLensGeo = trackGeo(new THREE.SphereGeometry(0.076, 16, 12));
  const objLens = new THREE.Mesh(objLensGeo, lensGlassMat);
  objLens.scale.set(1, 1, 0.28);
  objLens.position.z = -0.74;
  opticalTubeGroup.add(objLens);

  // Decorative brass trim collars
  const trimGeo = trackGeo(new THREE.TorusGeometry(0.08, 0.011, 8, 18));
  const trimFront = new THREE.Mesh(trimGeo, highlightBrassMat);
  trimFront.position.z = -0.54;
  opticalTubeGroup.add(trimFront);

  const trimRear = new THREE.Mesh(trimGeo, highlightBrassMat);
  trimRear.position.z = 0.28;
  opticalTubeGroup.add(trimRear);

  // Rear focuser drawtube, knurled focus wheels & rubber eyepiece cup
  const focuserGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.056, 0.22, 14));
  focuserGeo.rotateX(Math.PI / 2);
  const focuser = new THREE.Mesh(focuserGeo, highlightBrassMat);
  focuser.position.z = 0.39;
  opticalTubeGroup.add(focuser);

  const eyeCupGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.028, 0.065, 14));
  eyeCupGeo.rotateX(Math.PI / 2);
  const eyeCup = new THREE.Mesh(eyeCupGeo, rubberCupMat);
  eyeCup.position.z = 0.52;
  opticalTubeGroup.add(eyeCup);

  const eyeLensGeo = trackGeo(new THREE.CircleGeometry(0.022, 14));
  const eyeLens = new THREE.Mesh(eyeLensGeo, lensGlassMat);
  eyeLens.position.z = 0.554;
  opticalTubeGroup.add(eyeLens);

  // Twin focus knobs
  const focusShaftGeo = trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.17, 8));
  focusShaftGeo.rotateZ(Math.PI / 2);
  const focusShaft = new THREE.Mesh(focusShaftGeo, highlightBrassMat);
  focusShaft.position.set(0, -0.02, 0.37);
  opticalTubeGroup.add(focusShaft);

  const focusKnobGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 12));
  focusKnobGeo.rotateZ(Math.PI / 2);
  const knobL = new THREE.Mesh(focusKnobGeo, highlightBrassMat);
  knobL.position.set(-0.088, -0.02, 0.37);
  opticalTubeGroup.add(knobL);
  const knobR = new THREE.Mesh(focusKnobGeo, highlightBrassMat);
  knobR.position.set(0.088, -0.02, 0.37);
  opticalTubeGroup.add(knobR);

  // Miniature brass finderscope on top of the main barrel
  const finderBracketGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.065, 0.022));
  const brF = new THREE.Mesh(finderBracketGeo, highlightBrassMat);
  brF.position.set(0.03, 0.105, -0.26);
  opticalTubeGroup.add(brF);
  const brR = new THREE.Mesh(finderBracketGeo, highlightBrassMat);
  brR.position.set(0.03, 0.105, -0.04);
  opticalTubeGroup.add(brR);

  const finderTubeGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.018, 0.36, 12));
  finderTubeGeo.rotateX(Math.PI / 2);
  const finderTube = new THREE.Mesh(finderTubeGeo, highlightBrassMat);
  finderTube.position.set(0.03, 0.14, -0.15);
  opticalTubeGroup.add(finderTube);

  // Camera eye anchor slightly ahead of the pivot along optical -Z
  const eyepieceAnchor = new THREE.Object3D();
  eyepieceAnchor.position.set(0, 0, -0.45);
  altitudePivot.add(eyepieceAnchor);

  // 5. Cozy Brass Guide Lantern on Plinth Corner so the telescope gleams warmly at night
  const lanPostGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.92, 10));
  const lanPost = new THREE.Mesh(lanPostGeo, sharedMats.castIron);
  lanPost.position.set(-0.62, 0.65, -0.48);
  group.add(lanPost);

  const lanArmGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.025, 0.025));
  const lanArm = new THREE.Mesh(lanArmGeo, sharedMats.castIron);
  lanArm.position.set(-0.54, 1.1, -0.48);
  group.add(lanArm);

  const lanCapGeo = trackGeo(new THREE.ConeGeometry(0.075, 0.06, 8));
  const lanCap = new THREE.Mesh(lanCapGeo, highlightBrassMat);
  lanCap.position.set(-0.46, 1.07, -0.48);
  group.add(lanCap);

  const lanGlobeGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.038, 0.11, 8));
  const lanGlobe = new THREE.Mesh(lanGlobeGeo, sharedMats.lampGlass);
  lanGlobe.position.set(-0.46, 0.99, -0.48);
  group.add(lanGlobe);

  // 6. Generous invisible raycast collider covering tripod & optical tube for effortless aiming
  const hitProxyGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.62, 1.72, 10));
  const hitProxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const hitProxy = new THREE.Mesh(hitProxyGeo, hitProxyMat);
  hitProxy.position.y = 0.92;
  group.add(hitProxy);

  const pickTargets: THREE.Object3D[] = [hitProxy, mainTube, dewShield, focuser];

  return {
    group,
    pickTargets,
    opticalTubeGroup,
    eyepieceAnchor,
    yawPivot,
    altitudePivot,
    setAimAngles: (worldYaw: number, worldPitch: number) => {
      yawPivot.rotation.y = worldYaw;
      altitudePivot.rotation.x = worldPitch;
    },
    setHighlight: (highlighted: boolean, elapsed: number) => {
      const targetIntensity = highlighted ? 0.34 + 0.16 * Math.sin(elapsed * 6.0) : 0.12;
      highlightBrassMat.emissiveIntensity = THREE.MathUtils.lerp(
        highlightBrassMat.emissiveIntensity,
        targetIntensity,
        0.22
      );
      lensGlassMat.emissiveIntensity = highlighted ? 0.85 : 0.45;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.22, cy - r * 0.22, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.22, cy + r * 0.22, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.22, cy + r * 0.22, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.22, cy - r * 0.22, cx, cy - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCosmicSpeechBubble(
  canvas: HTMLCanvasElement,
  text: string,
  accentHex: string,
  topHex: string,
  bottomHex: string,
  tailAlign: 'left' | 'right'
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const bx = 34;
  const by = 24;
  const bw = W - 68;
  const bh = H - 134;
  const br = 54;
  const tailBaseX = tailAlign === 'left' ? bx + bw * 0.30 : bx + bw * 0.70;
  const tailTipX = tailAlign === 'left' ? tailBaseX - 30 : tailBaseX + 30;
  const tailTipY = by + bh + 72;

  const traceBubblePath = () => {
    ctx.beginPath();
    ctx.moveTo(bx + br, by);
    ctx.lineTo(bx + bw - br, by);
    ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + br);
    ctx.lineTo(bx + bw, by + bh - br);
    ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - br, by + bh);
    if (tailAlign === 'right') {
      ctx.lineTo(tailBaseX + 34, by + bh);
      ctx.quadraticCurveTo(tailBaseX + 26, by + bh + 40, tailTipX, tailTipY);
      ctx.quadraticCurveTo(tailBaseX - 4, by + bh + 34, tailBaseX - 24, by + bh);
    } else {
      ctx.lineTo(tailBaseX + 24, by + bh);
      ctx.quadraticCurveTo(tailBaseX + 4, by + bh + 34, tailTipX, tailTipY);
      ctx.quadraticCurveTo(tailBaseX - 26, by + bh + 40, tailBaseX - 34, by + bh);
    }
    ctx.lineTo(bx + br, by + bh);
    ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - br);
    ctx.lineTo(bx, by + br);
    ctx.quadraticCurveTo(bx, by, bx + br, by);
    ctx.closePath();
  };

  // Soft outer shadow + warm storybook gradient card fill
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.62)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  traceBubblePath();
  const grad = ctx.createLinearGradient(0, by, 0, by + bh);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.62, topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Crisp outer obsidian contour + rich accent filigree border
  ctx.save();
  traceBubblePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 13;
  ctx.strokeStyle = '#020617';
  ctx.stroke();

  ctx.lineWidth = 7;
  ctx.strokeStyle = accentHex;
  ctx.stroke();
  ctx.restore();

  // Delicate inner satin highlight frame + top gloss arc
  const inPad = 14;
  const ibx = bx + inPad;
  const iby = by + inPad;
  const ibw = bw - inPad * 2;
  const ibh = bh - inPad * 2;
  const ibr = br - 12;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ibx + ibr, iby);
  ctx.lineTo(ibx + ibw - ibr, iby);
  ctx.quadraticCurveTo(ibx + ibw, iby, ibx + ibw, iby + ibr);
  ctx.lineTo(ibx + ibw, iby + ibh - ibr);
  ctx.quadraticCurveTo(ibx + ibw, iby + ibh, ibx + ibw - ibr, iby + ibh);
  ctx.lineTo(ibx + ibr, iby + ibh);
  ctx.quadraticCurveTo(ibx, iby + ibh, ibx, iby + ibh - ibr);
  ctx.lineTo(ibx, iby + ibr);
  ctx.quadraticCurveTo(ibx, iby, ibx + ibr, iby);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.stroke();

  // Soft top highlight sheen
  ctx.clip();
  const sheen = ctx.createLinearGradient(0, iby, 0, iby + 72);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(ibx, iby, ibw, 72);
  ctx.restore();

  // Subtle corner starlight flourishes
  drawFourPointSparkle(ctx, bx + 44, by + 40, 12, accentHex);
  drawFourPointSparkle(ctx, bx + bw - 44, by + bh - 40, 12, accentHex);
  drawFourPointSparkle(ctx, bx + bw - 68, by + 34, 7, accentHex);

  // Word-wrapped dialogue text: darker (#020617), larger, thicker (800 weight + ink stroke)
  const wrapText = (fontPx: number) => {
    ctx.font = `800 ${fontPx}px "Outfit", "Plus Jakarta Sans", "Arial", sans-serif`;
    const words = text.split(' ');
    const lines: string[] = [];
    let cur = '';
    const maxW = bw - 112;
    for (let i = 0; i < words.length; i++) {
      const test = cur + words[i] + ' ';
      if (ctx.measureText(test).width > maxW && cur.length > 0) {
        lines.push(cur.trimEnd());
        cur = words[i] + ' ';
      } else {
        cur = test;
      }
    }
    if (cur.trim().length > 0) lines.push(cur.trimEnd());
    return lines;
  };

  let fontPx = 56;
  let lines = wrapText(fontPx);
  let lineH = 72;
  if (lines.length > 3) {
    fontPx = 47;
    lines = wrapText(fontPx);
    lineH = 60;
  }

  const visibleLines = Math.min(4, lines.length);
  const blockH = visibleLines * lineH;
  const startY = by + Math.max(26, (bh - blockH) * 0.5);

  ctx.font = `800 ${fontPx}px "Outfit", "Plus Jakarta Sans", "Arial", sans-serif`;
  ctx.fillStyle = '#020617';
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const centerX = bx + bw * 0.5;
  for (let i = 0; i < visibleLines; i++) {
    ctx.strokeText(lines[i], centerX, startY + i * lineH);
    ctx.fillText(lines[i], centerX, startY + i * lineH);
  }
}

export function createLittlePrincePlanet(isLow = false): LittlePrincePlanetRig {
  const group = new THREE.Group();
  group.name = 'Asteroide_B612_Pequeno_Principe';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const planetFloatGroup = new THREE.Group();
  group.add(planetFloatGroup);

  // Local warm golden sunlight illuminating B-612 clearly in deep space
  const planetSun = new THREE.PointLight(0xffe9b5, 42, 24, 1.4);
  planetSun.position.set(-4.8, 5.5, 6.2);
  planetFloatGroup.add(planetSun);

  // 1. Asteroid B-612 Body (sculpted cratered planetoid, lush polar meadow cap & warm atmospheric rim)
  const planetRadius = 2.38;
  const planetGeo = trackGeo(new THREE.IcosahedronGeometry(planetRadius, isLow ? 3 : 4));
  const pPos = planetGeo.attributes.position as THREE.BufferAttribute;
  const pCols = new Float32Array(pPos.count * 3);
  const cMeadow = new THREE.Color(0x84cc16);
  const cSand = new THREE.Color(0xf0c282);
  const cOchre = new THREE.Color(0xc98545);
  const cTerracotta = new THREE.Color(0x8c4a24);
  const tmpCol = new THREE.Color();

  const craterSpecs: Array<{ dir: THREE.Vector3; angRad: number; depth: number; rim: number }> = [
    { dir: new THREE.Vector3(-0.34, 0.22, 0.91).normalize(), angRad: 0.34, depth: 0.16, rim: 0.065 },
    { dir: new THREE.Vector3(0.55, 0.14, 0.82).normalize(), angRad: 0.26, depth: 0.13, rim: 0.05 },
    { dir: new THREE.Vector3(-0.78, -0.35, 0.52).normalize(), angRad: 0.30, depth: 0.14, rim: 0.055 },
    { dir: new THREE.Vector3(0.18, -0.58, 0.79).normalize(), angRad: 0.28, depth: 0.13, rim: 0.05 },
  ];
  const vertNorm = new THREE.Vector3();

  for (let i = 0; i < pPos.count; i++) {
    const vx = pPos.getX(i);
    const vy = pPos.getY(i);
    const vz = pPos.getZ(i);
    const len = Math.hypot(vx, vy, vz) || 1;
    const nx = vx / len;
    const ny = vy / len;
    const nz = vz / len;
    vertNorm.set(nx, ny, nz);

    // Organic terrain undulations, calmed smoothly at the summit crest where Prince & Rose stand
    const crestFlatten = 1 - THREE.MathUtils.smoothstep(ny, 0.62, 0.92);
    let bump =
      (Math.sin(nx * 5.4 + ny * 3.3) * Math.cos(nz * 4.9) * 0.105 +
        Math.sin((nx - nz) * 8.2 + ny * 2.1) * 0.045) *
      crestFlatten;

    // Carve concave impact craters with raised outer stone rims
    let craterBowlMask = 0;
    let craterRimMask = 0;
    for (let c = 0; c < craterSpecs.length; c++) {
      const cr = craterSpecs[c];
      const angle = Math.acos(THREE.MathUtils.clamp(vertNorm.dot(cr.dir), -1, 1));
      if (angle < cr.angRad * 1.45) {
        const u = angle / cr.angRad;
        if (u < 1.0) {
          const bowl = Math.cos(u * Math.PI * 0.5);
          bump -= bowl * bowl * cr.depth;
          craterBowlMask = Math.max(craterBowlMask, bowl * bowl);
        }
        const rimBell = Math.exp(-Math.pow((u - 1.02) * 3.6, 2));
        bump += rimBell * cr.rim;
        craterRimMask = Math.max(craterRimMask, rimBell);
      }
    }

    const r = planetRadius + bump;
    pPos.setXYZ(i, nx * r, ny * r, nz * r);

    const tTint = THREE.MathUtils.clamp(0.48 + bump * 4.0 + ny * 0.22, 0, 1);
    tmpCol
      .copy(cTerracotta)
      .lerp(cOchre, Math.min(1, tTint * 1.15))
      .lerp(cSand, Math.max(0, tTint - 0.32 + craterRimMask * 0.35));
    // Deepen crater floor contrast
    if (craterBowlMask > 0.05) {
      tmpCol.lerp(cTerracotta, craterBowlMask * 0.65);
    }
    // Soft moss-meadow patch on the upper summit plateau
    const meadowBlend = THREE.MathUtils.smoothstep(ny, 0.72, 0.94) * 0.52;
    if (meadowBlend > 0.01) {
      tmpCol.lerp(cMeadow, meadowBlend);
    }

    pCols[i * 3] = tmpCol.r;
    pCols[i * 3 + 1] = tmpCol.g;
    pCols[i * 3 + 2] = tmpCol.b;
  }
  planetGeo.setAttribute('color', new THREE.BufferAttribute(pCols, 3));
  planetGeo.computeVertexNormals();

  const planetMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: 0x45260e,
      emissiveIntensity: 0.44,
      roughness: 0.84,
      metalness: 0.04,
      fog: false,
    })
  );
  const planetMesh = new THREE.Mesh(planetGeo, planetMat);
  planetFloatGroup.add(planetMesh);

  // Warm celestial atmospheric halo sphere softly rim-lighting B-612
  const planetHaloGeo = trackGeo(new THREE.SphereGeometry(planetRadius * 1.13, 24, 18));
  const planetHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.11,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  const planetHalo = new THREE.Mesh(planetHaloGeo, planetHaloMat);
  planetFloatGroup.add(planetHalo);

  // Scattered sandstone boulders & pebbles tucked along slopes & crater rims
  const boulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa16236,
      emissive: 0x3b1d0a,
      emissiveIntensity: 0.28,
      roughness: 0.92,
      fog: false,
    })
  );
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.11, 0));
  const boulderSpots: Array<[number, number, number, number]> = [
    [-0.58, 0.42, 0.69, 1.05],
    [0.64, 0.34, 0.68, 0.92],
    [-0.22, -0.18, 0.95, 0.85],
    [0.36, -0.26, 0.89, 1.12],
    [-0.86, 0.14, 0.48, 0.95],
    [0.82, 0.08, 0.56, 0.78],
    [0.04, 0.74, 0.67, 0.66],
  ];
  for (const [rx, ry, rz, sc] of boulderSpots) {
    const rDir = new THREE.Vector3(rx, ry, rz).normalize();
    const rock = new THREE.Mesh(boulderGeo, boulderMat);
    rock.position.copy(rDir).multiplyScalar(planetRadius - 0.02);
    rock.scale.set(sc * 1.15, sc * 0.75, sc);
    rock.rotation.set(rx * 2.1, ry * 3.4, rz * 1.7);
    planetFloatGroup.add(rock);
  }

  // 2. Three Classic Sculpted Miniature Volcanoes (beveled crater rims, ember beds & multi-puff smoke)
  const volcanoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c4521,
      emissive: 0x261206,
      emissiveIntensity: 0.36,
      roughness: 0.88,
      fog: false,
    })
  );
  const craterRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3016,
      emissive: 0x1e0d04,
      emissiveIntensity: 0.28,
      roughness: 0.92,
      fog: false,
    })
  );
  const lavaMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      fog: false,
    })
  );
  const emberCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      fog: false,
    })
  );
  const volcanoGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.36, 0.46, 14, 1, false));
  const volcanoLipGeo = trackGeo(new THREE.TorusGeometry(0.152, 0.032, 8, 14));
  volcanoLipGeo.rotateX(Math.PI / 2);
  const craterGlowGeo = trackGeo(new THREE.CircleGeometry(0.13, 12));
  craterGlowGeo.rotateX(-Math.PI / 2);
  const emberCoreGeo = trackGeo(new THREE.CircleGeometry(0.068, 10));
  emberCoreGeo.rotateX(-Math.PI / 2);

  const volcanoConfigs: Array<{ dir: [number, number, number]; active: boolean; scale: number }> = [
    { dir: [-0.72, 0.56, 0.41], active: true, scale: 1.06 },
    { dir: [0.14, 0.52, 0.84], active: true, scale: 0.94 },
    { dir: [0.76, 0.44, -0.47], active: false, scale: 0.86 },
  ];

  const smokePuffs: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; normal: THREE.Vector3; phase: number }> = [];
  const puffGeo = trackGeo(new THREE.SphereGeometry(0.078, 8, 8));
  const puffMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      fog: false,
    })
  );

  for (let v = 0; v < volcanoConfigs.length; v++) {
    const cfg = volcanoConfigs[v];
    const dir = new THREE.Vector3(cfg.dir[0], cfg.dir[1], cfg.dir[2]).normalize();
    const vGroup = new THREE.Group();
    vGroup.position.copy(dir).multiplyScalar(planetRadius + 0.04);
    vGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    vGroup.scale.setScalar(cfg.scale);

    const cone = new THREE.Mesh(volcanoGeo, volcanoMat);
    cone.position.y = 0.12;
    vGroup.add(cone);

    const lip = new THREE.Mesh(volcanoLipGeo, craterRimMat);
    lip.position.y = 0.35;
    vGroup.add(lip);

    if (cfg.active) {
      const crater = new THREE.Mesh(craterGlowGeo, lavaMat);
      crater.position.y = 0.345;
      vGroup.add(crater);

      const core = new THREE.Mesh(emberCoreGeo, emberCoreMat);
      core.position.y = 0.352;
      vGroup.add(core);

      const tipWorld = dir.clone().multiplyScalar(planetRadius + 0.44);
      for (let pIdx = 0; pIdx < 3; pIdx++) {
        const puff = new THREE.Mesh(puffGeo, puffMat);
        puff.position.copy(tipWorld);
        planetFloatGroup.add(puff);
        smokePuffs.push({
          mesh: puff,
          basePos: tipWorld,
          normal: dir.clone(),
          phase: v * 1.9 + pIdx * 0.33,
        });
      }
    } else {
      const cap = new THREE.Mesh(craterGlowGeo, craterRimMat);
      cap.position.y = 0.34;
      vGroup.add(cap);
    }
    planetFloatGroup.add(vGroup);
  }

  // Sculpted Baobab Saplings (gnarled branching trunks & layered canopies) + tiny celestial wildflowers
  const sproutStemMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4d3319, emissive: 0x1a0e05, emissiveIntensity: 0.25, roughness: 0.88, fog: false })
  );
  const sproutLeafMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x15803d, emissiveIntensity: 0.38, roughness: 0.68, fog: false })
  );
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.068, 0.36, 8));
  const branchGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.032, 0.18, 7));
  const canopyGeo = trackGeo(new THREE.SphereGeometry(0.115, 9, 8));
  const baobabDirs: Array<[number, number, number, number]> = [
    [-0.92, -0.18, 0.34, 1.05],
    [0.90, -0.22, 0.36, 0.96],
    [-0.54, -0.68, 0.49, 0.88],
  ];
  for (const [bx, by, bz, sc] of baobabDirs) {
    const bDir = new THREE.Vector3(bx, by, bz).normalize();
    const bGroup = new THREE.Group();
    bGroup.position.copy(bDir).multiplyScalar(planetRadius - 0.04);
    bGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir);
    bGroup.scale.setScalar(sc);

    const trunk = new THREE.Mesh(trunkGeo, sproutStemMat);
    trunk.position.y = 0.16;
    trunk.rotation.z = 0.08;
    bGroup.add(trunk);

    const branchL = new THREE.Mesh(branchGeo, sproutStemMat);
    branchL.position.set(-0.055, 0.33, 0);
    branchL.rotation.z = 0.65;
    bGroup.add(branchL);

    const branchR = new THREE.Mesh(branchGeo, sproutStemMat);
    branchR.position.set(0.055, 0.31, 0.02);
    branchR.rotation.z = -0.6;
    bGroup.add(branchR);

    const puffSpecs: Array<[number, number, number, number]> = [
      [-0.085, 0.40, 0, 0.9],
      [0.09, 0.38, 0.02, 0.85],
      [0.0, 0.44, -0.01, 1.05],
    ];
    for (const [px, py, pz, psc] of puffSpecs) {
      const leaf = new THREE.Mesh(canopyGeo, sproutLeafMat);
      leaf.position.set(px, py, pz);
      leaf.scale.set(1.25 * psc, 0.68 * psc, 1.0 * psc);
      bGroup.add(leaf);
    }
    planetFloatGroup.add(bGroup);
  }

  // Tiny glowing wildflowers & watering can + golden lantern props on the summit meadow
  const flowerBladeGeo = trackGeo(new THREE.ConeGeometry(0.018, 0.11, 5));
  const flowerBloomGeo = trackGeo(new THREE.SphereGeometry(0.028, 7, 7));
  const flowerBloomMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false }));
  const flowerSpots: Array<[number, number, number]> = [
    [-0.14, 0.96, 0.24],
    [0.12, 0.95, 0.28],
    [0.02, 0.92, 0.39],
    [-0.25, 0.91, 0.33],
    [0.32, 0.90, 0.29],
  ];
  for (const [fx, fy, fz] of flowerSpots) {
    const fDir = new THREE.Vector3(fx, fy, fz).normalize();
    const fGroup = new THREE.Group();
    fGroup.position.copy(fDir).multiplyScalar(planetRadius - 0.01);
    fGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fDir);
    const blade = new THREE.Mesh(flowerBladeGeo, sproutLeafMat);
    blade.position.y = 0.05;
    fGroup.add(blade);
    const bloom = new THREE.Mesh(flowerBloomGeo, flowerBloomMat);
    bloom.position.y = 0.11;
    fGroup.add(bloom);
    planetFloatGroup.add(fGroup);
  }

  // Miniature sky-blue watering can ("regador") tucked gently between Prince & Rose
  const canDir = new THREE.Vector3(0.16, 0.94, 0.30).normalize();
  const canGroup = new THREE.Group();
  canGroup.position.copy(canDir).multiplyScalar(planetRadius - 0.01);
  canGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), canDir);
  planetFloatGroup.add(canGroup);

  const canBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.32, roughness: 0.38, metalness: 0.35, fog: false })
  );
  const canCopperMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x92400e, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.85, fog: false })
  );
  const canBodyGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.1, 0.16, 12));
  const canBody = new THREE.Mesh(canBodyGeo, canBodyMat);
  canBody.position.y = 0.08;
  canGroup.add(canBody);

  const canSpoutGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.026, 0.16, 8));
  const canSpout = new THREE.Mesh(canSpoutGeo, canCopperMat);
  canSpout.position.set(0.10, 0.12, 0.02);
  canSpout.rotation.z = -0.85;
  canGroup.add(canSpout);

  const canRoseHeadGeo = trackGeo(new THREE.ConeGeometry(0.032, 0.036, 8));
  const canRoseHead = new THREE.Mesh(canRoseHeadGeo, canCopperMat);
  canRoseHead.position.set(0.17, 0.17, 0.02);
  canRoseHead.rotation.z = -0.85;
  canGroup.add(canRoseHead);

  const canHandleGeo = trackGeo(new THREE.TorusGeometry(0.065, 0.013, 6, 12, Math.PI * 1.25));
  const canHandle = new THREE.Mesh(canHandleGeo, canCopperMat);
  canHandle.position.set(-0.07, 0.11, 0);
  canHandle.rotation.z = 1.1;
  canGroup.add(canHandle);

  // Tiny crooked golden star-lantern post beside the Prince
  const lanternDir = new THREE.Vector3(-0.66, 0.72, 0.21).normalize();
  const lanternGroup = new THREE.Group();
  lanternGroup.position.copy(lanternDir).multiplyScalar(planetRadius - 0.02);
  lanternGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lanternDir);
  planetFloatGroup.add(lanternGroup);

  const lanternPostGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.028, 0.56, 8));
  const lanternPost = new THREE.Mesh(lanternPostGeo, canCopperMat);
  lanternPost.position.y = 0.28;
  lanternGroup.add(lanternPost);

  const lanternArmGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 6));
  const lanternArm = new THREE.Mesh(lanternArmGeo, canCopperMat);
  lanternArm.position.set(0.06, 0.54, 0);
  lanternArm.rotation.z = -1.2;
  lanternGroup.add(lanternArm);

  const lanternBulbGeo = trackGeo(new THREE.SphereGeometry(0.052, 10, 8));
  const lanternBulb = new THREE.Mesh(lanternBulbGeo, flowerBloomMat);
  lanternBulb.position.set(0.125, 0.48, 0);
  lanternGroup.add(lanternBulb);

  // 3. O Pequeno Príncipe (detailed storybook sculpt standing on upper-left crest of B-612)
  const princeGroup = new THREE.Group();
  const princeDir = new THREE.Vector3(-0.42, 0.89, 0.16).normalize();
  princeGroup.position.copy(princeDir).multiplyScalar(planetRadius - 0.03);
  princeGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), princeDir);
  planetFloatGroup.add(princeGroup);

  // Dedicated Prince Materials
  const princeCoatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15803d, // royal emerald
      emissive: 0x064e3b,
      emissiveIntensity: 0.38,
      roughness: 0.52,
      fog: false,
    })
  );
  const princeLapelCreamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfefce8, // royal ivory
      emissive: 0x57534e,
      emissiveIntensity: 0.22,
      roughness: 0.55,
      fog: false,
    })
  );
  const princeCrimsonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626, // rich ruby crimson
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.38,
      roughness: 0.52,
      fog: false,
    })
  );
  const princeGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.44,
      roughness: 0.24,
      metalness: 0.88,
      fog: false,
    })
  );
  const princeTrouserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x475569,
      emissiveIntensity: 0.22,
      roughness: 0.65,
      fog: false,
    })
  );
  const princeBootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x090d16,
      emissiveIntensity: 0.2,
      roughness: 0.48,
      fog: false,
    })
  );
  const princeBootCuffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x334155,
      emissiveIntensity: 0.2,
      roughness: 0.55,
      fog: false,
    })
  );
  const princeSkinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde4cf, // warm peachy porcelain
      emissive: 0x7c4a2d,
      emissiveIntensity: 0.22,
      roughness: 0.62,
      fog: false,
    })
  );
  const princeBlushMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.45,
      fog: false,
    })
  );
  const princeHairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde047, // sunny golden locks
      emissive: 0xd97706,
      emissiveIntensity: 0.48,
      roughness: 0.42,
      fog: false,
    })
  );
  const princeHairHighlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a, // bright starlight highlights
      emissive: 0xeab308,
      emissiveIntensity: 0.52,
      roughness: 0.38,
      fog: false,
    })
  );
  const princeScarfMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.48,
      roughness: 0.48,
      fog: false,
    })
  );
  const princeEyebrowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xb45309, fog: false }));
  const princeEyeIrisMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0284c7, fog: false }));
  const princeEyePupilMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x030712, fog: false }));
  const princeCatchlightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  const princeMouthMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xbe123c, fog: false }));
  const woodStoolMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x78350f,
      emissive: 0x451a03,
      emissiveIntensity: 0.3,
      roughness: 0.62,
      fog: false,
    })
  );

  // A Cadeirinha do Pôr do Sol (The Little Prince's classic wooden sunset stool)
  const stoolGroup = new THREE.Group();
  stoolGroup.position.set(-0.28, 0, -0.16);
  stoolGroup.rotation.y = 0.35;
  princeGroup.add(stoolGroup);

  const stoolSeatGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.125, 0.03, 14));
  const stoolSeat = new THREE.Mesh(stoolSeatGeo, woodStoolMat);
  stoolSeat.position.y = 0.22;
  stoolGroup.add(stoolSeat);

  const stoolRimGeo = trackGeo(new THREE.TorusGeometry(0.12, 0.012, 6, 16));
  stoolRimGeo.rotateX(Math.PI / 2);
  const stoolRim = new THREE.Mesh(stoolRimGeo, woodStoolMat);
  stoolRim.position.y = 0.225;
  stoolGroup.add(stoolRim);

  const stoolLegGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.22, 8));
  for (let l = 0; l < 4; l++) {
    const a = (l * Math.PI) / 2 + Math.PI / 4;
    const leg = new THREE.Mesh(stoolLegGeo, woodStoolMat);
    leg.position.set(Math.cos(a) * 0.088, 0.11, Math.sin(a) * 0.088);
    leg.rotation.z = Math.cos(a) * 0.15;
    leg.rotation.x = Math.sin(a) * -0.15;
    stoolGroup.add(leg);
  }
  const stoolRungGeo = trackGeo(new THREE.TorusGeometry(0.082, 0.009, 6, 12));
  stoolRungGeo.rotateX(Math.PI / 2);
  const stoolRung = new THREE.Mesh(stoolRungGeo, woodStoolMat);
  stoolRung.position.y = 0.09;
  stoolGroup.add(stoolRung);

  // Prince Legs & Cavalier Boots with turned-down cuffs & gold buckles
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.064, 0.19, 6, 10));
  const bootShaftGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.064, 0.14, 10));
  const bootCuffGeo = trackGeo(new THREE.TorusGeometry(0.072, 0.018, 6, 14));
  bootCuffGeo.rotateX(Math.PI / 2);
  const bootToeGeo = trackGeo(new THREE.CapsuleGeometry(0.05, 0.07, 6, 8));
  bootToeGeo.rotateX(Math.PI / 2);
  const bootBuckleGeo = trackGeo(new THREE.BoxGeometry(0.046, 0.03, 0.022));

  for (const side of [-1, 1]) {
    const x = side * 0.088;
    const leg = new THREE.Mesh(legGeo, princeTrouserMat);
    leg.position.set(x, 0.24, 0);
    princeGroup.add(leg);

    const shaft = new THREE.Mesh(bootShaftGeo, princeBootMat);
    shaft.position.set(x, 0.095, 0);
    princeGroup.add(shaft);

    const cuff = new THREE.Mesh(bootCuffGeo, princeBootCuffMat);
    cuff.position.set(x, 0.162, 0);
    princeGroup.add(cuff);

    const toe = new THREE.Mesh(bootToeGeo, princeBootMat);
    toe.position.set(x, 0.045, 0.034);
    princeGroup.add(toe);

    const buckle = new THREE.Mesh(bootBuckleGeo, princeGoldMat);
    buckle.position.set(x, 0.115, 0.072);
    princeGroup.add(buckle);
  }

  // Upper body + animated torso
  const princeTorso = new THREE.Group();
  princeTorso.position.set(0, 0.34, 0);
  princeTorso.rotation.y = 0.14;
  princeGroup.add(princeTorso);

  // Tailored two-tier royal emerald coat + flared tails
  const coatUpperGeo = trackGeo(new THREE.CylinderGeometry(0.155, 0.142, 0.32, 14));
  const coatUpper = new THREE.Mesh(coatUpperGeo, princeCoatMat);
  coatUpper.position.y = 0.41;
  princeTorso.add(coatUpper);

  const coatSkirtGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.258, 0.28, 14));
  const coatSkirt = new THREE.Mesh(coatSkirtGeo, princeCoatMat);
  coatSkirt.position.y = 0.14;
  princeTorso.add(coatSkirt);

  const coatHemGeo = trackGeo(new THREE.TorusGeometry(0.254, 0.014, 6, 18));
  coatHemGeo.rotateX(Math.PI / 2);
  const coatHem = new THREE.Mesh(coatHemGeo, princeCrimsonMat);
  coatHem.position.y = 0.008;
  princeTorso.add(coatHem);

  // Iconic wide turned-back lapels (Ivory edge facing crimson lining!)
  const lapelBaseGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.26, 0.024));
  const lapelFaceGeo = trackGeo(new THREE.BoxGeometry(0.052, 0.24, 0.012));
  for (const side of [-1, 1]) {
    const lapelPivot = new THREE.Group();
    lapelPivot.position.set(side * 0.052, 0.41, 0.142);
    lapelPivot.rotation.z = side * -0.16;
    lapelPivot.rotation.y = side * 0.24;
    princeTorso.add(lapelPivot);

    const lapelBase = new THREE.Mesh(lapelBaseGeo, princeLapelCreamMat);
    lapelPivot.add(lapelBase);

    const lapelFace = new THREE.Mesh(lapelFaceGeo, princeCrimsonMat);
    lapelFace.position.z = 0.012;
    lapelPivot.add(lapelFace);
  }

  // Golden star brooch at the collar
  const starBroochGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.018, 8));
  starBroochGeo.rotateX(Math.PI / 2);
  const starBrooch = new THREE.Mesh(starBroochGeo, princeGoldMat);
  starBrooch.position.set(0, 0.54, 0.158);
  princeTorso.add(starBrooch);

  // Gilded star buttons along coat front
  const buttonGeo = trackGeo(new THREE.SphereGeometry(0.015, 8, 8));
  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(buttonGeo, princeGoldMat);
    btn.position.set(0, 0.46 - b * 0.068, 0.162);
    princeTorso.add(btn);
  }

  // Crimson waist sash + ornate gold filigree buckle
  const beltGeo = trackGeo(new THREE.CylinderGeometry(0.154, 0.154, 0.054, 14));
  const belt = new THREE.Mesh(beltGeo, princeCrimsonMat);
  belt.position.y = 0.275;
  princeTorso.add(belt);

  const beltBuckleGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.06, 0.028));
  const beltBuckle = new THREE.Mesh(beltBuckleGeo, princeGoldMat);
  beltBuckle.position.set(0, 0.275, 0.154);
  princeTorso.add(beltBuckle);

  // Ceremonial gold shoulder epaulettes with bullion fringe beads
  const epaulettePadGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.028, 0.092));
  const epauletteBeadGeo = trackGeo(new THREE.SphereGeometry(0.016, 7, 7));
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(epaulettePadGeo, princeGoldMat);
    pad.position.set(side * 0.18, 0.535, 0);
    pad.rotation.z = side * -0.18;
    princeTorso.add(pad);

    for (let f = -1; f <= 1; f++) {
      const bead = new THREE.Mesh(epauletteBeadGeo, princeGoldMat);
      bead.position.set(side * 0.228, 0.515, f * 0.028);
      princeTorso.add(bead);
    }
  }

  // Braided golden aiguillette cord draping across right chest
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.52, 0.02),
    new THREE.Vector3(0.14, 0.42, 0.15),
    new THREE.Vector3(0.04, 0.46, 0.16),
  ]);
  const cordGeo = trackGeo(new THREE.TubeGeometry(cordCurve, 12, 0.01, 6, false));
  const aiguilletteCord = new THREE.Mesh(cordGeo, princeGoldMat);
  princeTorso.add(aiguilletteCord);

  // Miniature ceremonial dress sword at left hip
  const swordGroup = new THREE.Group();
  swordGroup.position.set(-0.205, 0.26, -0.01);
  swordGroup.rotation.set(0.55, 0, 0.15);
  princeTorso.add(swordGroup);

  const scabbardGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.008, 0.38, 8));
  const scabbard = new THREE.Mesh(scabbardGeo, princeBootMat);
  scabbard.position.y = -0.15;
  swordGroup.add(scabbard);

  const scabbardChapeGeo = trackGeo(new THREE.ConeGeometry(0.012, 0.04, 8));
  scabbardChapeGeo.rotateX(Math.PI);
  const scabbardChape = new THREE.Mesh(scabbardChapeGeo, princeGoldMat);
  scabbardChape.position.y = -0.34;
  swordGroup.add(scabbardChape);

  const guardGeo = trackGeo(new THREE.BoxGeometry(0.072, 0.016, 0.024));
  const swordGuard = new THREE.Mesh(guardGeo, princeGoldMat);
  swordGuard.position.y = 0.04;
  swordGroup.add(swordGuard);

  const hiltGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.075, 8));
  const swordHilt = new THREE.Mesh(hiltGeo, princeGoldMat);
  swordHilt.position.y = 0.082;
  swordGroup.add(swordHilt);

  const pommelGeo = trackGeo(new THREE.SphereGeometry(0.02, 8, 8));
  const swordPommel = new THREE.Mesh(pommelGeo, princeGoldMat);
  swordPommel.position.y = 0.125;
  swordGroup.add(swordPommel);

  // Arms, white cuffs & sculpted hands
  const armSleeveGeo = trackGeo(new THREE.CapsuleGeometry(0.052, 0.22, 6, 8));
  const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.052, 0.038, 10));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.045, 9, 8));

  const princeLeftArmPivot = new THREE.Group();
  princeLeftArmPivot.position.set(-0.19, 0.495, 0.01);
  princeLeftArmPivot.rotation.set(0.08, 0, -0.22);
  princeTorso.add(princeLeftArmPivot);

  const leftSleeve = new THREE.Mesh(armSleeveGeo, princeCoatMat);
  leftSleeve.position.y = -0.13;
  princeLeftArmPivot.add(leftSleeve);
  const leftCuff = new THREE.Mesh(cuffGeo, princeTrouserMat);
  leftCuff.position.y = -0.245;
  princeLeftArmPivot.add(leftCuff);
  const leftHand = new THREE.Mesh(handGeo, princeSkinMat);
  leftHand.position.y = -0.285;
  princeLeftArmPivot.add(leftHand);

  const princeRightArmPivot = new THREE.Group();
  princeRightArmPivot.position.set(0.19, 0.495, 0.01);
  princeRightArmPivot.rotation.set(-0.28, 0, 0.26);
  princeTorso.add(princeRightArmPivot);

  const rightSleeve = new THREE.Mesh(armSleeveGeo, princeCoatMat);
  rightSleeve.position.y = -0.13;
  princeRightArmPivot.add(rightSleeve);
  const rightCuff = new THREE.Mesh(cuffGeo, princeTrouserMat);
  rightCuff.position.y = -0.245;
  princeRightArmPivot.add(rightCuff);
  const rightHand = new THREE.Mesh(handGeo, princeSkinMat);
  rightHand.position.y = -0.285;
  princeRightArmPivot.add(rightHand);

  // Expressive Head + Rosy Cheeks + Layered Starry Eyes & Eyebrows
  const princeHead = new THREE.Group();
  princeHead.position.set(0, 0.71, 0);
  princeTorso.add(princeHead);

  const headGeo = trackGeo(new THREE.SphereGeometry(0.215, 16, 14));
  const headMesh = new THREE.Mesh(headGeo, princeSkinMat);
  princeHead.add(headMesh);

  const earGeo = trackGeo(new THREE.SphereGeometry(0.038, 8, 8));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, princeSkinMat);
    ear.position.set(side * 0.205, -0.01, -0.01);
    ear.scale.set(0.55, 1.0, 0.75);
    princeHead.add(ear);
  }

  const noseGeo = trackGeo(new THREE.SphereGeometry(0.026, 8, 8));
  const nose = new THREE.Mesh(noseGeo, princeSkinMat);
  nose.position.set(0, -0.015, 0.21);
  princeHead.add(nose);

  const blushGeo = trackGeo(new THREE.SphereGeometry(0.038, 8, 8));
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(blushGeo, princeBlushMat);
    blush.position.set(side * 0.108, -0.044, 0.174);
    blush.scale.set(1.2, 0.75, 0.45);
    princeHead.add(blush);
  }

  // Storybook Eyes with sapphire iris, pupil & dual starry catchlights
  const eyeScleraGeo = trackGeo(new THREE.SphereGeometry(0.032, 10, 8));
  const eyeIrisGeo = trackGeo(new THREE.SphereGeometry(0.024, 10, 8));
  const eyePupilGeo = trackGeo(new THREE.SphereGeometry(0.014, 8, 8));
  const mainCatchGeo = trackGeo(new THREE.SphereGeometry(0.0085, 6, 6));
  const subCatchGeo = trackGeo(new THREE.SphereGeometry(0.0045, 6, 6));

  for (const side of [-1, 1]) {
    const eyeSclera = new THREE.Mesh(eyeScleraGeo, princeTrouserMat);
    eyeSclera.position.set(side * 0.074, 0.024, 0.19);
    eyeSclera.scale.set(1.0, 1.15, 0.6);
    princeHead.add(eyeSclera);

    const eyeIris = new THREE.Mesh(eyeIrisGeo, princeEyeIrisMat);
    eyeIris.position.set(side * 0.074, 0.024, 0.202);
    eyeIris.scale.set(1.0, 1.15, 0.5);
    princeHead.add(eyeIris);

    const eyePupil = new THREE.Mesh(eyePupilGeo, princeEyePupilMat);
    eyePupil.position.set(side * 0.074, 0.024, 0.208);
    eyePupil.scale.set(1.0, 1.15, 0.4);
    princeHead.add(eyePupil);

    const mainCatch = new THREE.Mesh(mainCatchGeo, princeCatchlightMat);
    mainCatch.position.set(side * 0.074 - 0.008, 0.032, 0.215);
    princeHead.add(mainCatch);

    const subCatch = new THREE.Mesh(subCatchGeo, princeCatchlightMat);
    subCatch.position.set(side * 0.074 + 0.006, 0.018, 0.215);
    princeHead.add(subCatch);
  }

  // Arched thoughtful golden-brown eyebrows
  const browGeo = trackGeo(new THREE.TorusGeometry(0.035, 0.006, 4, 8, Math.PI * 0.65));
  browGeo.rotateZ(Math.PI);
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, princeEyebrowMat);
    brow.position.set(side * 0.074, 0.068, 0.192);
    brow.rotation.y = side * 0.28;
    brow.rotation.z = side * -0.15;
    princeHead.add(brow);
  }

  // Gentle curved smile
  const smileGeo = trackGeo(new THREE.TorusGeometry(0.038, 0.008, 6, 12, Math.PI * 0.75));
  const smile = new THREE.Mesh(smileGeo, princeMouthMat);
  smile.position.set(0, -0.062, 0.194);
  smile.rotation.z = Math.PI * 1.12;
  princeHead.add(smile);

  // Layered Sculpted Golden Curly Hair (Wind-swept crown + brow bangs + side curls + highlights)
  const hairCrownGeo = trackGeo(new THREE.SphereGeometry(0.224, 14, 12));
  const hairCrown = new THREE.Mesh(hairCrownGeo, princeHairMat);
  hairCrown.position.set(0, 0.062, -0.026);
  hairCrown.scale.set(1.06, 0.88, 1.06);
  princeHead.add(hairCrown);

  const curlBallGeo = trackGeo(new THREE.SphereGeometry(1, 10, 8));
  // Rich array of curls with alternating base and highlight materials
  const curlSpecs: Array<[number, number, number, number, number, number, boolean]> = [
    // [x, y, z, sx, sy, sz, isHighlight]
    // Front brow bangs swooping naturally
    [-0.10, 0.185, 0.125, 0.095, 0.075, 0.085, false],
    [-0.03, 0.215, 0.145, 0.105, 0.082, 0.092, true],
    [0.05, 0.208, 0.142, 0.102, 0.080, 0.090, false],
    [0.125, 0.178, 0.105, 0.092, 0.074, 0.085, true],
    // Temple & ear framing locks
    [-0.185, 0.115, 0.045, 0.088, 0.096, 0.090, false],
    [0.188, 0.112, 0.045, 0.088, 0.096, 0.090, false],
    [-0.175, 0.025, -0.055, 0.084, 0.096, 0.090, true],
    [0.175, 0.025, -0.055, 0.084, 0.096, 0.090, true],
    // Crown crest curls caught in cosmic wind
    [-0.085, 0.252, 0.015, 0.098, 0.082, 0.096, true],
    [0.075, 0.255, 0.005, 0.102, 0.082, 0.096, false],
    [0.0, 0.265, -0.075, 0.105, 0.085, 0.098, true],
    // Back of head tufts
    [0.0, 0.155, -0.165, 0.125, 0.095, 0.095, false],
    [-0.115, 0.075, -0.155, 0.095, 0.095, 0.090, false],
    [0.115, 0.075, -0.155, 0.095, 0.095, 0.090, false],
  ];
  for (const [cx, cy, cz, sx, sy, sz, isHl] of curlSpecs) {
    const curl = new THREE.Mesh(curlBallGeo, isHl ? princeHairHighlightMat : princeHairMat);
    curl.position.set(cx, cy, cz);
    curl.scale.set(sx, sy, sz);
    princeHead.add(curl);
  }

  // Iconic long flowing golden silk scarf with knot & fringed tassel ends
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.164, 0.054, 10, 18));
  collarGeo.rotateX(Math.PI / 2);
  const scarfCollar = new THREE.Mesh(collarGeo, princeScarfMat);
  scarfCollar.position.set(0, 0.555, 0);
  princeTorso.add(scarfCollar);

  const knotGeo = trackGeo(new THREE.SphereGeometry(0.058, 10, 8));
  const scarfKnot = new THREE.Mesh(knotGeo, princeScarfMat);
  scarfKnot.position.set(-0.08, 0.535, 0.132);
  scarfKnot.scale.set(1.15, 0.9, 0.8);
  princeTorso.add(scarfKnot);

  const scarfPivots: THREE.Group[] = [];
  const scarfWidths = [0.24, 0.23, 0.21, 0.19];
  const scarfHeights = [0.092, 0.080, 0.066, 0.050];
  let parentScarfNode: THREE.Object3D = princeTorso;
  for (let s = 0; s < scarfWidths.length; s++) {
    const piv = new THREE.Group();
    if (s === 0) {
      piv.position.set(-0.145, 0.54, 0.02);
    } else {
      piv.position.set(-scarfWidths[s - 1] * 0.92, 0, 0);
    }
    parentScarfNode.add(piv);

    const segGeo = trackGeo(new THREE.BoxGeometry(scarfWidths[s], scarfHeights[s], 0.028));
    const segMesh = new THREE.Mesh(segGeo, princeScarfMat);
    segMesh.position.set(-scarfWidths[s] * 0.48, 0, 0);
    piv.add(segMesh);

    // Tasseled fringes at the scarf tail tip!
    if (s === scarfWidths.length - 1) {
      const fringeGeo = trackGeo(new THREE.ConeGeometry(0.016, 0.065, 5));
      fringeGeo.rotateZ(Math.PI / 2);
      for (let f = -2; f <= 2; f++) {
        const fringe = new THREE.Mesh(fringeGeo, princeGoldMat);
        fringe.position.set(-scarfWidths[s] * 0.96, f * 0.012, 0);
        piv.add(fringe);
      }
    }

    scarfPivots.push(piv);
    parentScarfNode = piv;
  }

  // 4. A Rosa inside her Translucent Crystal Cloche (standing on the upper-right crest of B-612)
  const roseGroup = new THREE.Group();
  const roseDir = new THREE.Vector3(0.45, 0.87, 0.18).normalize();
  roseGroup.position.copy(roseDir).multiplyScalar(planetRadius - 0.03);
  roseGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), roseDir);
  planetFloatGroup.add(roseGroup);

  // Dedicated Rose Materials
  const woodPlinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x451a03,
      emissive: 0x1c0a01,
      emissiveIntensity: 0.25,
      roughness: 0.55,
      fog: false,
    })
  );
  const clocheBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x78350f,
      emissiveIntensity: 0.38,
      roughness: 0.25,
      metalness: 0.88,
      fog: false,
    })
  );
  const velvetPadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x881337, // deep burgundy velvet cushion
      emissive: 0x4c0519,
      emissiveIntensity: 0.32,
      roughness: 0.92,
      fog: false,
    })
  );
  const roseStemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15803d, // botanical stem green
      emissive: 0x14532d,
      emissiveIntensity: 0.35,
      roughness: 0.62,
      fog: false,
    })
  );
  const roseLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x15803d,
      emissiveIntensity: 0.38,
      roughness: 0.54,
      fog: false,
    })
  );
  const roseVeinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x86efac,
      emissive: 0x22c55e,
      emissiveIntensity: 0.42,
      roughness: 0.5,
      fog: false,
    })
  );
  const roseThornMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c, // crimson-tipped sharp thorns
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.35,
      roughness: 0.55,
      fog: false,
    })
  );
  const innerPetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbe123c, // deep carmine velvet
      emissive: 0x9f1239,
      emissiveIntensity: 0.65,
      roughness: 0.35,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  const midPetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e, // vivid rose
      emissive: 0xe11d48,
      emissiveIntensity: 0.68,
      roughness: 0.34,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  const outerPetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfb7185, // soft coral blush
      emissive: 0xe11d48,
      emissiveIntensity: 0.6,
      roughness: 0.36,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  const roseHeartMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.4,
      fog: false,
    })
  );
  const dewDropMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.4,
      roughness: 0.08,
      metalness: 0.2,
      fog: false,
    })
  );

  // Antique Wood Plinth with stepped rim
  const woodPlinthGeo = trackGeo(new THREE.CylinderGeometry(0.405, 0.44, 0.06, 20));
  const woodPlinth = new THREE.Mesh(woodPlinthGeo, woodPlinthMat);
  woodPlinth.position.y = 0.03;
  roseGroup.add(woodPlinth);

  // Fluted cast-brass pedestal rim with celestial star studs
  const clocheBaseGeo = trackGeo(new THREE.CylinderGeometry(0.365, 0.395, 0.055, 20));
  const clocheBase = new THREE.Mesh(clocheBaseGeo, clocheBrassMat);
  clocheBase.position.y = 0.085;
  roseGroup.add(clocheBase);

  const starStudGeo = trackGeo(new THREE.ConeGeometry(0.012, 0.024, 4));
  for (let s = 0; s < 8; s++) {
    const a = (s * Math.PI * 2) / 8;
    const stud = new THREE.Mesh(starStudGeo, princeGoldMat);
    stud.position.set(Math.cos(a) * 0.382, 0.085, Math.sin(a) * 0.382);
    stud.rotation.y = a;
    stud.rotation.z = -Math.PI / 2;
    roseGroup.add(stud);
  }

  // Quilted burgundy velvet cushion
  const velvetPadGeo = trackGeo(new THREE.CylinderGeometry(0.305, 0.315, 0.032, 18));
  const velvetPad = new THREE.Mesh(velvetPadGeo, velvetPadMat);
  velvetPad.position.y = 0.125;
  roseGroup.add(velvetPad);

  // 3 Fallen velvety rose petals resting gently on the cushion
  const fallenPetalGeo = trackGeo(
    new THREE.SphereGeometry(0.075, 8, 6, 0, Math.PI * 0.85, 0.2, Math.PI * 0.65)
  );
  const fallenSpecs = [
    { x: 0.14, z: 0.08, ry: 0.6, rx: 0.3 },
    { x: -0.12, z: 0.12, ry: 2.1, rx: -0.25 },
    { x: 0.02, z: -0.15, ry: -1.4, rx: 0.2 },
  ];
  for (const fp of fallenSpecs) {
    const fallen = new THREE.Mesh(fallenPetalGeo, midPetalMat);
    fallen.position.set(fp.x, 0.142, fp.z);
    fallen.rotation.set(fp.rx, fp.ry, 0);
    fallen.scale.set(0.9, 0.25, 0.9);
    roseGroup.add(fallen);
  }

  // Internal romantic rose-gold glow light inside the cloche
  const roseGlowLight = new THREE.PointLight(0xff6688, 1.15, 3.2, 1.8);
  roseGlowLight.position.set(0, 0.48, 0);
  roseGroup.add(roseGlowLight);

  // S-Curved Botanical Stem with 5 sharp thorns and detailed veined leaves
  const roseStemPivot = new THREE.Group();
  roseStemPivot.position.y = 0.135;
  roseGroup.add(roseStemPivot);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.028, 0.12, 0.015),
    new THREE.Vector3(0.018, 0.25, -0.012),
    new THREE.Vector3(-0.015, 0.38, 0.018),
    new THREE.Vector3(0, 0.50, 0.008),
  ]);
  const roseStemGeo = trackGeo(new THREE.TubeGeometry(stemCurve, 20, 0.022, 8, false));
  const roseStem = new THREE.Mesh(roseStemGeo, roseStemMat);
  roseStemPivot.add(roseStem);

  // 5 Sharp Hooked Rose Thorns with Crimson Tips ("tenho meus espinhos contra os tigres!")
  const thornGeo = trackGeo(new THREE.ConeGeometry(0.016, 0.055, 6));
  const thornSpecs: Array<[number, number, number, number]> = [
    [0.08, -1, 0.018, 0.005],
    [0.17, 1, -0.005, 0.016],
    [0.26, -1, 0.005, -0.014],
    [0.35, 1, 0.018, 0.008],
    [0.43, -1, -0.012, 0.012],
  ];
  for (const [ty, dirX, ox, oz] of thornSpecs) {
    const thorn = new THREE.Mesh(thornGeo, roseThornMat);
    thorn.position.set(ox + dirX * 0.026, ty, oz);
    thorn.rotation.z = dirX * -1.15;
    thorn.rotation.y = dirX * 0.2;
    roseStemPivot.add(thorn);
  }

  // 4 Graceful Botanical Leaves with central raised leaf veins
  const leafBladeGeo = trackGeo(new THREE.SphereGeometry(0.095, 10, 8));
  const leafVeinGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.003, 0.18, 6));
  leafVeinGeo.rotateZ(Math.PI / 2);

  const leafSpecs: Array<[number, number, number, number, number, number]> = [
    [-0.095, 0.16, 0.02, 0.48, 0.2, 1.05],
    [0.098, 0.26, -0.01, -0.45, -0.25, 1.1],
    [-0.085, 0.36, 0.035, 0.56, 0.45, 0.95],
    [0.082, 0.44, -0.025, -0.52, -0.35, 0.88],
  ];
  for (const [lx, ly, lz, rz, ry, sc] of leafSpecs) {
    const leafGroup = new THREE.Group();
    leafGroup.position.set(lx, ly, lz);
    leafGroup.rotation.set(0.15, ry, rz);
    leafGroup.scale.set(sc, sc, sc);
    roseStemPivot.add(leafGroup);

    const blade = new THREE.Mesh(leafBladeGeo, roseLeafMat);
    blade.scale.set(1.45, 0.22, 0.7);
    leafGroup.add(blade);

    const vein = new THREE.Mesh(leafVeinGeo, roseVeinMat);
    vein.position.set(0, 0.014, 0);
    leafGroup.add(vein);
  }

  // Multi-tiered Blooming Rose Head with 5-point green calyx
  const roseBudGroup = new THREE.Group();
  roseBudGroup.position.set(0, 0.52, 0.008);
  roseStemPivot.add(roseBudGroup);

  // Calyx sepals curling under blossom base
  const sepalGeo = trackGeo(new THREE.ConeGeometry(0.036, 0.15, 5));
  for (let sp = 0; sp < 5; sp++) {
    const a = (sp * Math.PI * 2) / 5;
    const sepalPivot = new THREE.Group();
    sepalPivot.position.y = -0.022;
    sepalPivot.rotation.y = a;
    roseBudGroup.add(sepalPivot);

    const sepal = new THREE.Mesh(sepalGeo, roseLeafMat);
    sepal.position.set(0.072, -0.015, 0);
    sepal.rotation.z = -1.25;
    sepal.scale.set(0.55, 1.0, 1.15);
    sepalPivot.add(sepal);
  }

  // Center golden stamen filaments & pollen heart
  const roseHeartGeo = trackGeo(new THREE.SphereGeometry(0.028, 8, 8));
  const roseHeart = new THREE.Mesh(roseHeartGeo, roseHeartMat);
  roseHeart.position.y = 0.09;
  roseBudGroup.add(roseHeart);

  const stamenGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.032, 6));
  for (let st = 0; st < 6; st++) {
    const a = (st * Math.PI * 2) / 6;
    const stamen = new THREE.Mesh(stamenGeo, princeGoldMat);
    stamen.position.set(Math.cos(a) * 0.02, 0.075, Math.sin(a) * 0.02);
    stamen.rotation.z = Math.cos(a) * 0.25;
    stamen.rotation.x = Math.sin(a) * 0.25;
    roseBudGroup.add(stamen);
  }

  // Tier 1: Tight swirling core petals (the spiral vortex heart)
  const coreSwirlGeo = trackGeo(
    new THREE.SphereGeometry(0.075, 12, 10, 0, Math.PI * 1.25, 0.1, Math.PI * 0.8)
  );
  for (let c = 0; c < 3; c++) {
    const a = (c * Math.PI * 2) / 3;
    const corePetal = new THREE.Mesh(coreSwirlGeo, innerPetalMat);
    corePetal.position.set(Math.cos(a) * 0.015, 0.045, Math.sin(a) * 0.015);
    corePetal.rotation.y = a + 0.4;
    corePetal.rotation.z = -0.22;
    corePetal.scale.set(0.85, 1.15, 0.85);
    roseBudGroup.add(corePetal);
  }

  // Tier 2: Middle tier (6 cupped, sculpted velvety petals)
  const midPetalGeo = trackGeo(
    new THREE.SphereGeometry(0.118, 10, 8, 0, Math.PI * 0.88, 0.18, Math.PI * 0.72)
  );
  for (let p = 0; p < 6; p++) {
    const a = (p * Math.PI * 2) / 6 + 0.25;
    const petalPivot = new THREE.Group();
    petalPivot.position.y = 0.028;
    petalPivot.rotation.y = a;
    roseBudGroup.add(petalPivot);

    const petal = new THREE.Mesh(midPetalGeo, midPetalMat);
    petal.position.set(0.022, 0.02, 0);
    petal.rotation.z = -0.38;
    petalPivot.add(petal);
  }

  // Tier 3: Outer blossom tier (8 broad, velvety crimson-to-coral blush petals)
  const outerPetalGeo = trackGeo(
    new THREE.SphereGeometry(0.152, 10, 8, 0, Math.PI * 0.84, 0.22, Math.PI * 0.68)
  );
  for (let p = 0; p < 8; p++) {
    const a = (p * Math.PI * 2) / 8;
    const petalPivot = new THREE.Group();
    petalPivot.position.y = 0.01;
    petalPivot.rotation.y = a;
    roseBudGroup.add(petalPivot);

    const petal = new THREE.Mesh(outerPetalGeo, outerPetalMat);
    petal.position.set(0.042, 0.012, 0);
    petal.rotation.z = -0.72;
    petalPivot.add(petal);

    // Crystalline morning dew drops resting on 3 outer petals!
    if (p === 1 || p === 4 || p === 6) {
      const dewGeo = trackGeo(new THREE.SphereGeometry(0.012, 6, 6));
      const dew = new THREE.Mesh(dewGeo, dewDropMat);
      dew.position.set(0.13, 0.05, 0.02);
      petalPivot.add(dew);
    }
  }

  // 4 Gentle Floating Golden Pollen Motes inside the glass cloche
  const pollenGeo = trackGeo(new THREE.SphereGeometry(0.016, 6, 6));
  const pollenMotes: Array<{ mesh: THREE.Mesh; radius: number; baseY: number; speed: number; phase: number }> = [];
  for (let m = 0; m < 4; m++) {
    const mote = new THREE.Mesh(pollenGeo, roseHeartMat);
    roseGroup.add(mote);
    pollenMotes.push({
      mesh: mote,
      radius: 0.15 + (m % 2) * 0.08,
      baseY: 0.38 + m * 0.14,
      speed: 0.95 + m * 0.35,
      phase: (m * Math.PI) / 2,
    });
  }

  // Crystal Bell Cloche (Redoma de Vidro) with gold collar & star crown finial
  const clocheGlassMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      fog: false,
    })
  );
  const clocheCollarGeo = trackGeo(new THREE.TorusGeometry(0.325, 0.014, 8, 24));
  clocheCollarGeo.rotateX(Math.PI / 2);
  const clocheCollar = new THREE.Mesh(clocheCollarGeo, clocheBrassMat);
  clocheCollar.position.y = 0.142;
  roseGroup.add(clocheCollar);

  const clocheBodyGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.33, 0.72, 20, 1, true));
  const clocheBody = new THREE.Mesh(clocheBodyGeo, clocheGlassMat);
  clocheBody.position.y = 0.5;
  clocheBody.renderOrder = 15;
  roseGroup.add(clocheBody);

  const clocheDomeGeo = trackGeo(new THREE.SphereGeometry(0.32, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2));
  const clocheDome = new THREE.Mesh(clocheDomeGeo, clocheGlassMat);
  clocheDome.position.y = 0.86;
  clocheDome.renderOrder = 15;
  roseGroup.add(clocheDome);

  const clocheRingGeo = trackGeo(new THREE.TorusGeometry(0.048, 0.012, 8, 14));
  clocheRingGeo.rotateX(Math.PI / 2);
  const clocheCrownRing = new THREE.Mesh(clocheRingGeo, clocheBrassMat);
  clocheCrownRing.position.y = 1.185;
  roseGroup.add(clocheCrownRing);

  const clocheKnobGeo = trackGeo(new THREE.SphereGeometry(0.042, 10, 8));
  const clocheKnob = new THREE.Mesh(clocheKnobGeo, clocheBrassMat);
  clocheKnob.position.y = 1.222;
  roseGroup.add(clocheKnob);

  // Ornate 6-pointed star finial crown on top of the cloche
  const clocheStarFinialGeo = trackGeo(new THREE.ConeGeometry(0.024, 0.065, 6));
  const clocheStarFinial = new THREE.Mesh(clocheStarFinialGeo, princeGoldMat);
  clocheStarFinial.position.y = 1.285;
  roseGroup.add(clocheStarFinial);

  // 5. Golden Orbiting Star Dust Ring around B-612 (subtle golden glow speck visible to naked eye)
  const orbitStarCount = isLow ? 14 : 26;
  const orbitPositions = new Float32Array(orbitStarCount * 3);
  for (let i = 0; i < orbitStarCount; i++) {
    const a = (i / orbitStarCount) * Math.PI * 2;
    const r = 3.2 + (i % 3) * 0.48;
    orbitPositions[i * 3] = Math.cos(a) * r;
    orbitPositions[i * 3 + 1] = Math.sin(a * 2.0) * 0.85 + 0.6;
    orbitPositions[i * 3 + 2] = Math.sin(a) * r;
  }
  const orbitGeo = trackGeo(new THREE.BufferGeometry());
  orbitGeo.setAttribute('position', new THREE.BufferAttribute(orbitPositions, 3));
  const orbitMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xfef08a,
      size: 0.24,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      fog: false,
    })
  );
  const orbitPoints = new THREE.Points(orbitGeo, orbitMat);
  planetFloatGroup.add(orbitPoints);

  // Orbiting glowing mini-moonlet around Asteroid B-612
  const moonOrbitPivot = new THREE.Group();
  moonOrbitPivot.rotation.z = 0.24;
  planetFloatGroup.add(moonOrbitPivot);

  const moonletGeo = trackGeo(new THREE.SphereGeometry(0.105, 12, 10));
  const moonletMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 0.72,
      roughness: 0.45,
      fog: false,
    })
  );
  const moonlet = new THREE.Mesh(moonletGeo, moonletMat);
  moonlet.position.set(3.55, 0.35, 0);
  moonOrbitPivot.add(moonlet);

  // 6. Twin Cosmic Comic Speech Bubbles (high-res 1024x512 parchment cards, clean bold ink)
  const princeCanvas = document.createElement('canvas');
  princeCanvas.width = 1024;
  princeCanvas.height = 512;
  const princeTex = new THREE.CanvasTexture(princeCanvas);
  princeTex.colorSpace = THREE.SRGBColorSpace;
  princeTex.anisotropy = 4;
  textures.push(princeTex);

  const princeBubbleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: princeTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      fog: false,
    })
  );
  const bubbleGeo = trackGeo(new THREE.PlaneGeometry(6.15, 3.075));
  const princeBubbleMesh = new THREE.Mesh(bubbleGeo, princeBubbleMat);
  princeBubbleMesh.position.set(-3.12, 5.15, 0.28);
  princeBubbleMesh.renderOrder = 40;
  princeBubbleMesh.visible = false;
  planetFloatGroup.add(princeBubbleMesh);

  const roseCanvas = document.createElement('canvas');
  roseCanvas.width = 1024;
  roseCanvas.height = 512;
  const roseTex = new THREE.CanvasTexture(roseCanvas);
  roseTex.colorSpace = THREE.SRGBColorSpace;
  roseTex.anisotropy = 4;
  textures.push(roseTex);

  const roseBubbleMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: roseTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      fog: false,
    })
  );
  const roseBubbleMesh = new THREE.Mesh(bubbleGeo, roseBubbleMat);
  roseBubbleMesh.position.set(3.12, 5.15, 0.28);
  roseBubbleMesh.renderOrder = 41;
  roseBubbleMesh.visible = false;
  planetFloatGroup.add(roseBubbleMesh);

  let dialoguePairIdx = 0;
  let pairElapsed = 0;
  const PAIR_DURATION = 12.0; // +30% longer vs prior 9.2s!
  let renderedPairIdx = -1;

  const syncPairTextures = (idx: number) => {
    const pair = LITTLE_PRINCE_DIALOGUES[idx % LITTLE_PRINCE_DIALOGUES.length];
    drawCosmicSpeechBubble(
      princeCanvas,
      pair.prince,
      '#d97706',
      '#fffef6',
      '#fef3c7',
      'right'
    );
    princeTex.needsUpdate = true;

    drawCosmicSpeechBubble(
      roseCanvas,
      pair.rose,
      '#e11d48',
      '#fffafb',
      '#ffe4e6',
      'left'
    );
    roseTex.needsUpdate = true;
    renderedPairIdx = idx;
  };
  syncPairTextures(0);

  return {
    group,
    resetDialogue: () => {
      pairElapsed = 0.25;
      if (renderedPairIdx !== dialoguePairIdx) {
        syncPairTextures(dialoguePairIdx);
      }
    },
    update: (dt: number, elapsed: number, telescopeActive: boolean) => {
      // Gentle asteroid levitation, orbiting moonlet & rotating starlight ring
      planetFloatGroup.position.y = Math.sin(elapsed * 0.65) * 0.14;
      orbitPoints.rotation.y = elapsed * 0.22;
      orbitPoints.rotation.z = Math.sin(elapsed * 0.3) * 0.14;
      moonOrbitPivot.rotation.y = elapsed * 0.38 + 1.2;

      // Active volcano puffs rising & fading smoothly
      for (let i = 0; i < smokePuffs.length; i++) {
        const sp = smokePuffs[i];
        const cycle = (elapsed * 0.42 + sp.phase) % 1;
        sp.mesh.position
          .copy(sp.basePos)
          .addScaledVector(sp.normal, cycle * 0.95);
        sp.mesh.position.x += Math.sin(elapsed * 1.8 + sp.phase * 3.0) * 0.085;
        const sizeCurve = Math.sin(cycle * Math.PI);
        sp.mesh.scale.setScalar(0.45 + sizeCurve * 1.15);
      }

      // Little Prince 4-segment silk scarf rippling smoothly in cosmic breeze
      for (let s = 0; s < scarfPivots.length; s++) {
        const phase = elapsed * 3.1 - s * 0.65;
        scarfPivots[s].rotation.z = Math.sin(phase) * (0.14 + s * 0.04) + (s === 0 ? 0.06 : 0);
        scarfPivots[s].rotation.y = Math.cos(phase * 0.78) * (0.16 + s * 0.045);
      }

      // Rose gently swaying & glowing pollen motes drifting inside her crystal bell
      roseStemPivot.rotation.z = Math.sin(elapsed * 1.45) * 0.065;
      roseStemPivot.rotation.x = Math.cos(elapsed * 1.15) * 0.04;
      for (let m = 0; m < pollenMotes.length; m++) {
        const pm = pollenMotes[m];
        const a = elapsed * pm.speed + pm.phase;
        pm.mesh.position.set(
          Math.cos(a) * pm.radius,
          pm.baseY + Math.sin(elapsed * 1.4 + pm.phase) * 0.09,
          Math.sin(a) * pm.radius
        );
      }

      // Dialogue progression & speaker animation (+30% duration)
      if (telescopeActive) {
        pairElapsed += dt;
        if (pairElapsed >= PAIR_DURATION) {
          pairElapsed = 0;
          dialoguePairIdx = (dialoguePairIdx + 1) % LITTLE_PRINCE_DIALOGUES.length;
          syncPairTextures(dialoguePairIdx);
        }

        // Prince speaks immediately (0..11.85s); Rose answers at 2.15s (2.15..11.95s)
        const princeAlpha =
          pairElapsed < 0.42
            ? pairElapsed / 0.42
            : pairElapsed > 11.15
              ? Math.max(0, 1 - (pairElapsed - 11.15) / 0.7)
              : 1;
        const roseAlpha =
          pairElapsed < 2.15
            ? 0
            : pairElapsed < 2.60
              ? (pairElapsed - 2.15) / 0.45
              : pairElapsed > 11.25
                ? Math.max(0, 1 - (pairElapsed - 11.25) / 0.7)
                : 1;

        princeBubbleMesh.visible = princeAlpha > 0.02;
        princeBubbleMat.opacity = princeAlpha;
        roseBubbleMesh.visible = roseAlpha > 0.02;
        roseBubbleMat.opacity = roseAlpha;

        // Expressive speaker nods & arm gesture while talking
        const princeTalking = pairElapsed < 4.6;
        const roseTalking = pairElapsed >= 2.2 && pairElapsed < 10.2;

        princeHead.rotation.y = princeTalking
          ? 0.24 + Math.sin(elapsed * 4.5) * 0.12
          : 0.14 + Math.sin(elapsed * 1.2) * 0.06;
        princeHead.rotation.x = princeTalking ? Math.sin(elapsed * 6.2) * 0.08 : 0;
        princeRightArmPivot.rotation.x = princeTalking
          ? -0.68 + Math.sin(elapsed * 5.0) * 0.24
          : -0.28;

        roseBudGroup.scale.setScalar(
          roseTalking ? 1.05 + Math.sin(elapsed * 5.2) * 0.065 : 1.0
        );
        roseGlowLight.intensity = roseTalking
          ? 1.45 + Math.sin(elapsed * 5.5) * 0.35
          : 0.85 + Math.sin(elapsed * 1.5) * 0.15;
      } else {
        princeBubbleMesh.visible = false;
        roseBubbleMesh.visible = false;
        princeHead.rotation.set(0, Math.sin(elapsed * 0.9) * 0.12, 0);
        princeRightArmPivot.rotation.x = -0.28;
        roseBudGroup.scale.setScalar(1.0);
        roseGlowLight.intensity = 0.75 + Math.sin(elapsed * 1.2) * 0.12;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
