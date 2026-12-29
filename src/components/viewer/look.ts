import { AlwaysStencilFunc, BackSide, Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, NotEqualStencilFunc, ReplaceStencilOp } from "three";

type Look = { color: string; roughness: number; metalness?: number; tissue?: boolean };

/** Muted, matte tissue. Satin copper. Soft ivory plastic. Nothing wet. */
const LOOKS: [prefix: string, look: Look][] = [
  ["uterus", { color: "#d3a09b", roughness: 0.74, tissue: true }],
  ["cervix", { color: "#d3a09b", roughness: 0.74, tissue: true }],
  ["cervical_canal", { color: "#e2c9c3", roughness: 0.7, tissue: true }],
  ["vagina", { color: "#d8aeaa", roughness: 0.78, tissue: true }],
  ["lining", { color: "#a95865", roughness: 0.8, tissue: true }],
  ["tube", { color: "#d9aba3", roughness: 0.74, tissue: true }],
  ["ovary", { color: "#e3cab6", roughness: 0.76, tissue: true }],
  ["ligament", { color: "#dac0b4", roughness: 0.78, tissue: true }],
  ["coil", { color: "#df9a63", roughness: 0.3, metalness: 1 }],
  ["reservoir", { color: "#e4d8cc", roughness: 0.46 }],
  ["threads", { color: "#6b5f69", roughness: 0.6 }],
];
const PLASTIC: Look = { color: "#e6dbd0", roughness: 0.36 };

/** Every viewer makes its own materials, so highlights never leak. */
export function createMaterial(name: string, hasColors: boolean) {
  const look = LOOKS.find(([prefix]) => name.startsWith(prefix))?.[1] ?? PLASTIC;
  return new MeshPhysicalMaterial({
    // When chosen, a part marks its own pixels so the outline can go around them.
    stencilRef: 1,
    stencilFunc: AlwaysStencilFunc,
    stencilZPass: ReplaceStencilOp,
    color: look.color,
    roughness: look.roughness,
    metalness: look.metalness ?? 0,
    vertexColors: hasColors,
    // A faint velvet edge, which stands in for light passing through tissue.
    sheen: look.tissue ? 0.45 : 0,
    sheenRoughness: 0.55,
    sheenColor: new Color("#ffd8cc"),
    envMapIntensity: look.metalness ? 1.5 : 1,
  });
}

/** An outline of constant screen width, so choice never relies on colour alone. */
export function createOutline(sleeve = false) {
  const material = new MeshBasicMaterial({ color: "#23685f", side: sleeve ? BackSide : DoubleSide, transparent: true, depthWrite: false });
  if (!sleeve) {
    material.stencilWrite = true;
    material.stencilRef = 1;
    material.stencilFunc = NotEqualStencilFunc;
  }
  // Drawn a hair nearer, so it wins over tissue that lies flush with the part.
  const lift = sleeve ? "0.0" : "0.09";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n#define OUTLINE 0.0032")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        mvPosition.xyz += normalize(normalMatrix * normal) * OUTLINE * -mvPosition.z;
        mvPosition.z += ${lift};
        gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  return material;
}
