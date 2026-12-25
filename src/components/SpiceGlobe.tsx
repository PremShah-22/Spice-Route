import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import type { CulinaryRegion, SpiceTradeRoute } from '../types/culinary';
import { latLngToVector3 } from '../utils/culinaryMath';

interface SpiceGlobeProps {
  regions: CulinaryRegion[];
  routes: SpiceTradeRoute[];
  selectedRegionId: string;
  stampedIds: string[];
  isDark: boolean;
  onSelectRegion: (regionId: string) => void;
  showRoutes: boolean;
  autoRotate: boolean;
}

const GLOBE_RADIUS = 2.05;

// Reusable module-level scratch vectors to avoid GC inside animation loop
const _targetCamPos = new THREE.Vector3();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _pointer = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildEarthTexture(isDark: boolean): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 2048;
  const height = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bctx = bumpCanvas.getContext('2d')!;

  // Ocean gradient — warm charcoal slate in dark mode, archival parchment-teal in light mode
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (isDark) {
    oceanGrad.addColorStop(0, '#14171a');
    oceanGrad.addColorStop(0.5, '#191d21');
    oceanGrad.addColorStop(1, '#121518');
  } else {
    oceanGrad.addColorStop(0, '#cfc7b9');
    oceanGrad.addColorStop(0.5, '#dfd8cc');
    oceanGrad.addColorStop(1, '#cac1b2');
  }
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  bctx.fillStyle = '#181818';
  bctx.fillRect(0, 0, width, height);

  // Subtle cartographic graticule lines
  ctx.strokeStyle = isDark ? 'rgba(220, 198, 170, 0.08)' : 'rgba(60, 48, 36, 0.11)';
  ctx.lineWidth = 1;
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  for (let lng = -165; lng <= 180; lng += 15) {
    const x = ((lng + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Equator subtle accent line
  ctx.strokeStyle = isDark ? 'rgba(217, 138, 43, 0.16)' : 'rgba(180, 90, 38, 0.22)';
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Render accurate continents & country boundaries from world-atlas TopoJSON
  const topo = countriesAtlas as unknown as Topology<{ countries: GeometryCollection }>;
  const countriesGeo = feature(topo, topo.objects.countries);

  const projectRing = (targetCtx: CanvasRenderingContext2D, ring: number[][]) => {
    if (ring.length === 0) return;
    let prevX = ((ring[0][0] + 180) / 360) * width;
    let prevY = ((90 - ring[0][1]) / 180) * height;
    targetCtx.moveTo(prevX, prevY);
    for (let i = 1; i < ring.length; i++) {
      const x = ((ring[i][0] + 180) / 360) * width;
      const y = ((90 - ring[i][1]) / 180) * height;
      // Avoid antimeridian horizontal streaks
      if (Math.abs(x - prevX) > width * 0.5) {
        targetCtx.moveTo(x, y);
      } else {
        targetCtx.lineTo(x, y);
      }
      prevX = x;
      prevY = y;
    }
    targetCtx.closePath();
  };

  const fillGeo = (
    targetCtx: CanvasRenderingContext2D,
    fillStyle: string,
    strokeStyle: string,
    lineWidth: number
  ) => {
    targetCtx.fillStyle = fillStyle;
    targetCtx.strokeStyle = strokeStyle;
    targetCtx.lineWidth = lineWidth;

    for (const f of countriesGeo.features) {
      const geom = f.geometry;
      if (!geom) continue;
      targetCtx.beginPath();
      if (geom.type === 'Polygon') {
        for (const ring of geom.coordinates) {
          projectRing(targetCtx, ring as number[][]);
        }
      } else if (geom.type === 'MultiPolygon') {
        for (const poly of geom.coordinates) {
          for (const ring of poly) {
            projectRing(targetCtx, ring as number[][]);
          }
        }
      }
      targetCtx.fill();
      targetCtx.stroke();
    }
  };

  if (isDark) {
    fillGeo(ctx, '#2c2622', '#4c3e33', 1.1);
  } else {
    fillGeo(ctx, '#b9a68b', '#8e7a60', 1.1);
  }

  fillGeo(bctx, '#a8a8a8', '#525252', 1.0);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  return { colorMap, bumpMap };
}

export default function SpiceGlobe({
  regions,
  routes,
  selectedRegionId,
  stampedIds,
  isDark,
  onSelectRegion,
  showRoutes,
  autoRotate,
}: SpiceGlobeProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const callbacksRef = useRef({ onSelectRegion });
  callbacksRef.current = { onSelectRegion };

  const stateRef = useRef({
    selectedRegionId,
    stampedIds,
    isDark,
    showRoutes,
    autoRotate,
  });
  stateRef.current = { selectedRegionId, stampedIds, isDark, showRoutes, autoRotate };

  const sceneHandlesRef = useRef<{
    updateTheme?: (dark: boolean) => void;
    updateSelection?: (selectedId: string, stamps: string[]) => void;
    updateRoutesVisibility?: (visible: boolean) => void;
    focusRegion?: (regionId: string) => void;
    triggerRender?: () => void;
  }>({});

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareWebGL();
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('3D globe view is unavailable in this browser.');
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D globe paused because graphics context was interrupted.');
    };
    const handleContextRestored = () => {
      setWebglError(null);
      sceneHandlesRef.current.triggerRender?.();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();

    // Studio environment reflections for brass markers & ocean speculars
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const getIdealDistance = (aspect: number) => {
      const halfExtent = 2.58;
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(18));
      const distV = halfExtent / tanHalfFov;
      const distH = halfExtent / (tanHalfFov * Math.max(aspect, 0.5));
      return Math.max(distV, distH);
    };

    const initialAspect = width / height;
    const idealDist = getIdealDistance(initialAspect);
    const camera = new THREE.PerspectiveCamera(36, initialAspect, 0.1, 100);
    // Start facing India / Arabian Sea / Europe spice corridor
    const initialVec = latLngToVector3(24, 60, idealDist);
    camera.position.set(initialVec.x, initialVec.y, initialVec.z);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 4.0;
    controls.maxDistance = 11.4;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.rotateSpeed = 0.65;

    // Warm/cool 3-point studio lighting rig
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.3);
    keyLight.position.set(7, 5, 6);
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xdce8f7, 0x3b281c, 0.95);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xe58a42, 1.05);
    rimLight.position.set(-6, 3, -5);
    scene.add(rimLight);

    // Subtle brass equatorial armillary ring framing the globe
    const armillaryGroup = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(GLOBE_RADIUS + 0.34, 0.008, 12, 128);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xb88b52,
      metalness: 0.85,
      roughness: 0.28,
      transparent: true,
      opacity: 0.32,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    armillaryGroup.add(ringMesh);
    scene.add(armillaryGroup);

    // Earth sphere with procedural world-atlas TopoJSON texture
    const textures = buildEarthTexture(stateRef.current.isDark);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    textures.colorMap.anisotropy = maxAniso;
    textures.bumpMap.anisotropy = maxAniso;

    const globeGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
    const globeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.colorMap,
      bumpMap: textures.bumpMap,
      bumpScale: 0.032,
      roughness: 0.72,
      metalness: 0.08,
    });
    const globeMesh = new THREE.Mesh(globeGeo, globeMat);
    scene.add(globeMesh);

    // Subtle Fresnel atmospheric rim shader
    const atmosGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.055, 48, 36);
    const atmosMat = new THREE.ShaderMaterial({
      uniforms: {
        glowColor: { value: new THREE.Color(stateRef.current.isDark ? 0xd97a38 : 0xc27b3f) },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vViewPosition = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vec3 viewDir = normalize(vViewPosition);
          float rim = pow(1.0 - max(dot(vNormal, viewDir), 0.0), 3.4);
          gl_FragColor = vec4(glowColor, rim * 0.38);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    scene.add(atmosMesh);

    // Subtle background starfield using InstancedMesh-free lightweight Points
    const starCount = 320;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 14 + Math.random() * 14;
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe6d6be,
      size: 0.055,
      transparent: true,
      opacity: stateRef.current.isDark ? 0.55 : 0.0,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Composite 3-part culinary capital pin markers (collar ring + tapered stem + bead)
    const markerGroup = new THREE.Group();
    const hitProxies: THREE.Mesh[] = [];
    const pinHandles = new Map<
      string,
      {
        group: THREE.Group;
        headMat: THREE.MeshStandardMaterial;
        collarMat: THREE.MeshStandardMaterial;
        stemMat: THREE.MeshStandardMaterial;
      }
    >();

    const collarGeo = new THREE.TorusGeometry(0.048, 0.008, 10, 24);
    const stemGeo = new THREE.CylinderGeometry(0.008, 0.013, 0.095, 10);
    const headGeo = new THREE.SphereGeometry(0.032, 14, 14);
    const hitGeo = new THREE.SphereGeometry(0.13, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    for (const region of regions) {
      const pos = latLngToVector3(region.lat, region.lng, GLOBE_RADIUS);
      _vA.set(pos.x, pos.y, pos.z);
      const normal = _vA.clone().normalize();

      const pin = new THREE.Group();
      pin.position.copy(_vA);
      _quat.setFromUnitVectors(_up, normal);
      pin.quaternion.copy(_quat);

      const collarMat = new THREE.MeshStandardMaterial({
        color: 0xd9a24e,
        metalness: 0.85,
        roughness: 0.28,
      });
      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.006;
      pin.add(collar);

      const stemMat = new THREE.MeshStandardMaterial({
        color: 0x3a2e26,
        metalness: 0.4,
        roughness: 0.65,
      });
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 0.048;
      pin.add(stem);

      const headMat = new THREE.MeshStandardMaterial({
        color: 0xc85a26,
        emissive: 0xc85a26,
        emissiveIntensity: 0.35,
        metalness: 0.25,
        roughness: 0.25,
      });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 0.105;
      pin.add(head);

      const proxy = new THREE.Mesh(hitGeo, hitMat);
      proxy.position.y = 0.06;
      proxy.userData = { regionId: region.id, regionName: region.name };
      pin.add(proxy);
      hitProxies.push(proxy);

      markerGroup.add(pin);
      pinHandles.set(region.id, { group: pin, headMat, collarMat, stemMat });
    }
    scene.add(markerGroup);

    // Animated spice trade routes (elevated Bezier curves + traveling spice pearls)
    const routesGroup = new THREE.Group();
    const regionLookup = new Map(regions.map((r) => [r.id, r]));
    const routeCurves: {
      curve: THREE.QuadraticBezierCurve3;
      pearl: THREE.Mesh;
      speed: number;
      phase: number;
    }[] = [];

    const pearlGeo = new THREE.SphereGeometry(0.022, 10, 10);
    const pearlMat = new THREE.MeshStandardMaterial({
      color: 0xf6c373,
      emissive: 0xe68a32,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.2,
    });

    const routeLineMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.isDark ? 0xd98a2b : 0xb54e1d,
      transparent: true,
      opacity: stateRef.current.isDark ? 0.34 : 0.44,
    });

    routes.forEach((route, idx) => {
      const from = regionLookup.get(route.fromId);
      const to = regionLookup.get(route.toId);
      if (!from || !to) return;

      const pA = latLngToVector3(from.lat, from.lng, GLOBE_RADIUS + 0.02);
      const pB = latLngToVector3(to.lat, to.lng, GLOBE_RADIUS + 0.02);
      _vA.set(pA.x, pA.y, pA.z);
      _vB.set(pB.x, pB.y, pB.z);
      const dist = _vA.distanceTo(_vB);
      _vMid
        .copy(_vA)
        .add(_vB)
        .multiplyScalar(0.5)
        .normalize()
        .multiplyScalar(GLOBE_RADIUS + 0.18 + Math.min(0.85, dist * 0.24));

      const curve = new THREE.QuadraticBezierCurve3(_vA.clone(), _vMid.clone(), _vB.clone());
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.0065, 6, false);
      const tube = new THREE.Mesh(tubeGeo, routeLineMat);
      routesGroup.add(tube);

      const pearl = new THREE.Mesh(pearlGeo, pearlMat);
      routesGroup.add(pearl);
      routeCurves.push({
        curve,
        pearl,
        speed: 0.09 + (idx % 4) * 0.022,
        phase: (idx * 0.19) % 1,
      });
    });

    routesGroup.visible = stateRef.current.showRoutes;
    scene.add(routesGroup);

    const applySelectionVisuals = (selectedId: string, stamps: string[]) => {
      const stampedSet = new Set(stamps);
      for (const [id, handle] of pinHandles.entries()) {
        const isSelected = id === selectedId;
        const isStamped = stampedSet.has(id);
        handle.group.scale.setScalar(isSelected ? 1.48 : isStamped ? 1.15 : 0.96);
        if (isSelected) {
          handle.headMat.color.setHex(0xff8440);
          handle.headMat.emissive.setHex(0xff6b26);
          handle.headMat.emissiveIntensity = 1.05;
          handle.collarMat.color.setHex(0xffcf7a);
        } else if (isStamped) {
          handle.headMat.color.setHex(0xd9a24e);
          handle.headMat.emissive.setHex(0xc48a33);
          handle.headMat.emissiveIntensity = 0.45;
          handle.collarMat.color.setHex(0xf3cf88);
        } else {
          handle.headMat.color.setHex(0xc85a26);
          handle.headMat.emissive.setHex(0x8c3712);
          handle.headMat.emissiveIntensity = 0.25;
          handle.collarMat.color.setHex(0x9e7d52);
        }
      }
    };

    applySelectionVisuals(stateRef.current.selectedRegionId, stateRef.current.stampedIds);

    // Smooth camera focus transition state
    let focusActive = false;
    const focusOnRegion = (regionId: string) => {
      const region = regionLookup.get(regionId);
      if (!region) return;
      const minComfort = getIdealDistance(camera.aspect);
      const currentDist = camera.position.length();
      const targetDist = Math.max(minComfort * 0.92, Math.min(currentDist, minComfort * 1.06));
      const target = latLngToVector3(region.lat, region.lng, targetDist);
      _targetCamPos.set(target.x, target.y, target.z);
      focusActive = true;
    };

    controls.addEventListener('start', () => {
      focusActive = false;
    });

    // Raycasting for click/hover selection
    const raycaster = new THREE.Raycaster();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const name = String(hits[0].object.userData.regionName ?? '');
        setHoveredName(name);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredName(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const id = String(hits[0].object.userData.regionId ?? '');
        if (id) {
          callbacksRef.current.onSelectRegion(id);
          focusOnRegion(id);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Theme updater
    const currentTextures = { colorMap: textures.colorMap, bumpMap: textures.bumpMap };
    const updateTheme = (dark: boolean) => {
      const next = buildEarthTexture(dark);
      next.colorMap.anisotropy = maxAniso;
      next.bumpMap.anisotropy = maxAniso;
      globeMat.map = next.colorMap;
      globeMat.bumpMap = next.bumpMap;
      globeMat.needsUpdate = true;
      currentTextures.colorMap.dispose();
      currentTextures.bumpMap.dispose();
      currentTextures.colorMap = next.colorMap;
      currentTextures.bumpMap = next.bumpMap;

      atmosMat.uniforms.glowColor.value.setHex(dark ? 0xd97a38 : 0xb87439);
      starMat.opacity = dark ? 0.55 : 0.0;
      routeLineMat.color.setHex(dark ? 0xd98a2b : 0xb54e1d);
      routeLineMat.opacity = dark ? 0.34 : 0.44;
    };

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 90);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      if (focusActive) {
        const lerpAlpha = 1 - Math.exp(-5.0 * dt);
        camera.position.lerp(_targetCamPos, lerpAlpha);
        if (camera.position.distanceTo(_targetCamPos) < 0.04) {
          focusActive = false;
        }
      } else if (stateRef.current.autoRotate && !isSoftwareGl) {
        const angle = dt * 0.08;
        const x = camera.position.x;
        const z = camera.position.z;
        camera.position.x = x * Math.cos(angle) - z * Math.sin(angle);
        camera.position.z = x * Math.sin(angle) + z * Math.cos(angle);
      }

      if (routesGroup.visible) {
        for (const r of routeCurves) {
          const t = (elapsed * r.speed + r.phase) % 1;
          r.curve.getPointAt(t, r.pearl.position);
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(animate);
      } else {
        frameId = requestAnimationFrame(animate);
      }
    };

    sceneHandlesRef.current = {
      updateTheme,
      updateSelection: applySelectionVisuals,
      updateRoutesVisibility: (visible: boolean) => {
        routesGroup.visible = visible;
      },
      focusRegion: focusOnRegion,
      triggerRender: () => {
        renderer.render(scene, camera);
      },
    };

    animate();

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 300);
      const h = Math.max(container.clientHeight, 320);
      const nextAspect = w / h;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const comfortDist = getIdealDistance(nextAspect);
      if (camera.position.length() < comfortDist * 0.85) {
        camera.position.setLength(comfortDist);
      }
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      envRT.dispose();
      currentTextures.colorMap.dispose();
      currentTextures.bumpMap.dispose();
      globeGeo.dispose();
      globeMat.dispose();
      atmosGeo.dispose();
      atmosMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      collarGeo.dispose();
      stemGeo.dispose();
      headGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      pearlGeo.dispose();
      pearlMat.dispose();
      routeLineMat.dispose();
      renderer.dispose();
    };
  }, [regions, routes]);

  useEffect(() => {
    sceneHandlesRef.current.updateTheme?.(isDark);
  }, [isDark]);

  useEffect(() => {
    sceneHandlesRef.current.updateSelection?.(selectedRegionId, stampedIds);
  }, [selectedRegionId, stampedIds]);

  useEffect(() => {
    sceneHandlesRef.current.updateRoutesVisibility?.(showRoutes);
  }, [showRoutes]);

  useEffect(() => {
    sceneHandlesRef.current.focusRegion?.(selectedRegionId);
  }, [selectedRegionId]);

  if (webglError) {
    return (
      <div
        data-testid="spice-globe-fallback"
        className="w-full h-full flex items-center justify-center p-8 text-center rounded-xl border border-stone-300/70 dark:border-stone-800 bg-[#EFE9DE] dark:bg-[#1A1715]"
      >
        <p className="text-sm text-stone-600 dark:text-stone-400 max-w-sm">{webglError}</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full" data-testid="spice-globe-container">
      <div ref={mountRef} className="w-full h-full" />
      {hoveredName && (
        <div className="pointer-events-none absolute top-4 left-4 px-3 py-1.5 rounded-md bg-[#110F0E]/90 text-[#F4EFE6] text-xs font-medium tracking-wide border border-[#C85A26]/40">
          {hoveredName}
        </div>
      )}
    </div>
  );
}
