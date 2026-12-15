// Carrousel 3D « Ce que je propose » : roue en éventail de dossiers (three.js).
// Chargé à la demande quand la section approche de l'écran (voir ServicesCarousel.astro).
import {
  AmbientLight,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  Shape,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

export type CarouselItem = {
  label: string;
  desc: string;
  cat: string;
  href: string | null;
  folder: string; // URL de la façade
  previews: string[]; // URLs des fiches d'aperçu
  pts: [number, number][]; // contour normalisé (0..1, y vers le haut)
  side: string; // couleur de tranche
  aspect: number; // hauteur / largeur
};
export type CarouselData = {
  frontTop: number;
  items: CarouselItem[];
  soon: string;
};

const W = 1.6; // largeur d'un dossier (unités 3D)
const WHEEL = 7.5; // rayon de la roue
const GAP = 0.32; // écart angulaire entre deux dossiers

interface Folder {
  ready: boolean;
  p: number;
  holder: Group;
  mesh: Mesh;
  files: Mesh[];
  yFront: number;
  localPlane: Plane;
  plane: Plane;
  sideColor: Color;
}

export function mountCarousel(root: HTMLElement, data: CarouselData): boolean {
  const stage = root.querySelector<HTMLElement>("[data-stage]")!;
  const label = root.querySelector<HTMLElement>("[data-label]")!;
  const desc = root.querySelector<HTMLElement>("[data-desc]")!;
  const cat = root.querySelector<HTMLElement>("[data-cat]")!;
  const go = root.querySelector<HTMLAnchorElement>("[data-go]")!;
  const dots = root.querySelector<HTMLElement>("[data-dots]")!;
  const items = data.items;
  const N = items.length;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return false; // pas de WebGL : la liste de liens reste affichée
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  stage.appendChild(renderer.domElement);

  // ---------- état ----------
  let current = 0;
  let target = 0;
  let idle = 0;
  const mod = (i: number) => ((i % N) + N) % N;
  const active = () => mod(Math.round(target));

  dots.innerHTML = items
    .map(
      (_, i) =>
        `<button type="button" role="tab" data-i="${i}"><span class="sr-only"></span></button>`,
    )
    .join("");
  dots
    .querySelectorAll("span")
    .forEach((s, i) => (s.textContent = items[i]!.label));

  function setLabel() {
    const it = items[active()]!;
    label.textContent = it.label;
    desc.textContent = it.desc;
    cat.textContent = it.cat;
    if (it.href) {
      go.href = it.href;
      go.removeAttribute("aria-disabled");
      go.textContent = go.dataset.text ?? "";
    } else {
      go.removeAttribute("href");
      go.setAttribute("aria-disabled", "true");
      go.textContent = data.soon;
    }
    dots
      .querySelectorAll("button")
      .forEach((b, i) =>
        b.setAttribute("aria-selected", String(i === active())),
      );
  }
  function goTo(i: number) {
    let d = i - active();
    if (d > N / 2) d -= N;
    if (d < -N / 2) d += N;
    target = Math.round(target) + d;
    idle = 0;
    setLabel();
  }
  function step(d: number) {
    target = Math.round(target) + d;
    idle = 0;
    setLabel();
  }
  function open() {
    const it = items[active()]!;
    if (it.href) location.href = it.href;
  }
  root.querySelector("[data-prev]")!.addEventListener("click", () => step(-1));
  root.querySelector("[data-next]")!.addEventListener("click", () => step(1));
  dots.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (b) goTo(Number(b.dataset.i));
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  setLabel();

  // ---------- scène ----------
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 100);
  scene.add(new AmbientLight(0xffffff, 0.75 * Math.PI));
  const sun = new DirectionalLight(0xfff4dc, 0.55 * Math.PI);
  sun.position.set(-3, 4, 6);
  scene.add(sun);

  const loader = new TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  // Un objet reste caché tant que sa texture n'est pas chargée (sinon il s'affiche en noir).
  const tex = (url: string, onLoad: () => void): Texture => {
    const t = loader.load(url, onLoad);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  };

  const folders = items.map((f, i) => {
    const entry = { ready: false, p: 0 } as Folder;
    const H = W * f.aspect;
    const shape = new Shape(
      f.pts.map(([x, y]) => new Vector2((x - 0.5) * W, (y - 0.5) * H)),
    );
    const geo = new ExtrudeGeometry(shape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.018,
      bevelSegments: 3,
      curveSegments: 6,
      UVGenerator: {
        generateTopUV: (_g, v, a, b, c) =>
          [a, b, c].map(
            (k) => new Vector2(v[k * 3]! / W + 0.5, v[k * 3 + 1]! / H + 0.5),
          ),
        generateSideWallUV: () => [
          new Vector2(),
          new Vector2(),
          new Vector2(),
          new Vector2(),
        ],
      },
    });
    geo.translate(0, 0, -0.035);
    const sideColor = new Color(f.side);
    const mesh = new Mesh(geo, [
      new MeshBasicMaterial({ map: tex(f.folder, () => (entry.ready = true)) }),
      new MeshLambertMaterial({ color: sideColor.clone() }),
    ]);
    mesh.userData.i = i;
    const holder = new Group();
    holder.add(mesh);
    scene.add(holder);

    // Aperçus : devant le dossier mais coupés sous le bord de la façade, ils sortent de la fente.
    const yFront = (data.frontTop - 0.5) * H;
    const localPlane = new Plane(new Vector3(0, 1, 0), -yFront);
    const plane = new Plane();
    const files = f.previews.map((url) => {
      const m: Mesh = new Mesh(
        new PlaneGeometry(0.62, 0.82),
        new MeshBasicMaterial({
          map: tex(url, () => (m.userData.ready = true)),
          transparent: true,
          alphaTest: 0.4,
          clippingPlanes: [plane],
        }),
      );
      m.userData.i = i;
      m.visible = false;
      mesh.add(m);
      return m;
    });
    Object.assign(entry, {
      holder,
      mesh,
      files,
      yFront,
      localPlane,
      plane,
      sideColor,
    });
    return entry;
  });

  // Le canvas déborde sous la scène jusqu'au bas de la section : les dossiers latéraux
  // ne sont plus coupés par une ligne horizontale, seulement par les bords de la page.
  // setViewOffset garde le cadrage de la scène et prolonge simplement la vue vers le bas.
  const canvas = renderer.domElement;
  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const rs = root.getBoundingClientRect();
    const st = stage.getBoundingClientRect();
    const above = Math.max(0, Math.round(st.top - rs.top));
    const below = Math.max(0, Math.round(rs.bottom - st.bottom));
    // le canvas couvre toute la section, au-dessus et en dessous de la scène
    const fullH = h + above + below;
    renderer.setSize(w, fullH, false);
    canvas.style.height = `${fullH}px`;
    canvas.style.top = `${-above}px`;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, 0, -above, w, fullH);
    // dossier central : ~30 % de la largeur sur ordinateur, ~52 % sur téléphone (les voisins dépassent sur les bords),
    // réduit seulement si la scène est trop basse (les aperçus peuvent déborder vers le titre)
    const frac = w < 600 ? 0.52 : 0.3;
    const t = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max((W * 1.1) / (frac * 2 * t * camera.aspect), 1.2 / t);
    camera.position.set(0, 0.1, dist);
    camera.lookAt(0, 0.18, 0);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  ro.observe(root);
  resize();

  // ---------- interactions ----------
  let down: { x: number; c: number } | null = null;
  let moved = 0;
  const tilt = { x: 0, y: 0 };
  const ray = new Raycaster();
  const ptr = new Vector2();
  stage.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, c: target };
    moved = 0;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add("is-dragging");
  });
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    tilt.x = (e.clientY - r.top) / r.height - 0.5;
    tilt.y = (e.clientX - r.left) / r.width - 0.5;
    if (!down) return;
    const dx = e.clientX - down.x;
    moved = Math.max(moved, Math.abs(dx));
    target = down.c - dx / (r.width * 0.35);
    idle = 0;
  });
  stage.addEventListener("pointerleave", () => {
    tilt.x = tilt.y = 0;
  });
  const up = (e: PointerEvent) => {
    if (!down) return;
    stage.classList.remove("is-dragging");
    const wasDrag = moved > 6;
    down = null;
    if (wasDrag) {
      target = Math.round(target);
      setLabel();
      return;
    }
    const r = canvas.getBoundingClientRect();
    ptr.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(
      folders.map((f) => f.mesh),
      true,
    )[0];
    if (!hit) return;
    const i = hit.object.userData.i as number;
    if (i === active()) open();
    else goTo(i);
  };
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);

  // Glisser à deux doigts sur un trackpad : le défilement horizontal fait tourner la roue,
  // le défilement vertical reste libre pour parcourir la page.
  let wheelEnd: ReturnType<typeof setTimeout> | undefined;
  stage.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      const px = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
      target += px / (stage.clientWidth * 0.35);
      idle = 0;
      clearTimeout(wheelEnd);
      wheelEnd = setTimeout(() => {
        target = Math.round(target);
        setLabel();
      }, 140);
    },
    { passive: false },
  );

  // ---------- animation ----------
  let visible = true;
  new IntersectionObserver(([en]) => {
    visible = !!en?.isIntersecting;
  }).observe(stage);

  let last = performance.now();
  let time = 0;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;
    if (!visible) return;
    if (!reduce && !down) {
      idle += dt;
      if (idle > 5) step(1); // rotation automatique douce
    }
    current += (target - current) * (reduce ? 1 : 1 - Math.pow(0.0015, dt));

    folders.forEach((it, i) => {
      let d = mod(i - current);
      if (d > N / 2) d -= N; // écart signé avec le centre, en boucle
      const th = d * GAP;
      const ad = Math.abs(d);
      const f = Math.max(0, 1 - ad); // 1 au centre, 0 dès le voisin
      // Avec 6 dossiers, celui à ±3 passe d'un bord à l'autre : il s'efface avant (utile sur écran très large).
      const fade = Math.min(1, Math.max(0, (2.9 - ad) / 0.6));
      it.holder.visible = it.ready && fade > 0;
      it.holder.position.set(
        Math.sin(th) * WHEEL,
        (Math.cos(th) - 1) * WHEEL,
        -ad * 0.35,
      );
      it.holder.rotation.set(0, -th * 0.55, -th); // incliné vers l'extérieur, légèrement tourné
      it.holder.scale.setScalar(0.86 + 0.22 * f);
      it.mesh.position.y = reduce ? 0 : Math.sin(time * 1.2) * 0.03 * f;
      it.mesh.rotation.x = f * (-tilt.x * 0.22);
      it.mesh.rotation.y = f * (tilt.y * 0.3);
      const mats = it.mesh.material as [MeshBasicMaterial, MeshLambertMaterial];
      mats[1].color.copy(it.sideColor);
      for (const m of mats) {
        if (m.transparent !== fade < 1) {
          m.transparent = fade < 1;
          m.needsUpdate = true;
        }
        m.opacity = fade;
      }

      // aperçus : sortent quand le dossier est au centre et que la roue s'est posée
      const out = ad < 0.5 && Math.abs(target - current) < 0.06 ? 1 : 0;
      it.p +=
        (out - it.p) * (reduce ? 1 : 1 - Math.pow(out ? 0.02 : 0.0005, dt));
      it.files.forEach((c, k) => {
        const o = k - 1;
        const q = Math.min(
          1,
          Math.max(0, it.p * 1.35 - Math.abs(o) * 0.12 - (o > 0 ? 0.1 : 0)),
        );
        const e = q * q * (3 - 2 * q);
        c.visible = !!c.userData.ready && it.p > 0.01;
        c.position.set(
          o * 0.27 * e,
          it.yFront - 0.47 + e * (0.38 + (o === 0 ? 0.08 : 0)),
          0.064 + (o === 0 ? 0.004 : 0) - Math.abs(o) * 0.001,
        );
        c.rotation.z = -o * 0.13 * e;
      });
      it.holder.updateMatrixWorld(true);
      it.plane.copy(it.localPlane).applyMatrix4(it.mesh.matrixWorld);
    });
    renderer.render(scene, camera);
  });
  return true;
}
