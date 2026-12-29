/** Bóveda de cielo: degradado con halo hacia el sol. Acompaña a la cámara. */
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { CIELOS, LUZ, type Entorno, type Momento } from './ambientes';

export class Cielo {
  readonly malla: Mesh<SphereGeometry, ShaderMaterial>;
  constructor() {
    const m = new ShaderMaterial({
      side: BackSide, depthWrite: false, depthTest: false,
      uniforms: { horizonte: { value: new Color() }, cenit: { value: new Color() }, halo: { value: new Color() }, sol: { value: new Vector3() } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 horizonte, cenit, halo, sol; varying vec3 d;
        float az(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
        void main(){ vec3 n = normalize(d); float h = clamp(n.y, 0., 1.);
        vec3 c = mix(horizonte, cenit, 1. - pow(1. - h, 2.2)); float s = max(0., dot(normalize(n.xz + 1e-5), normalize(sol.xz)));
        c = mix(c, halo, pow(s, 4.) * exp(-h * 5.) * smoothstep(-.01, .06, n.y) * .7);
        gl_FragColor = vec4(c + (az(gl_FragCoord.xy) - .5) / 300., 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.malla = new Mesh(new SphereGeometry(60, 48, 24), m); this.malla.frustumCulled = false; this.malla.renderOrder = -10; this.malla.name = 'cielo';
    this.malla.onBeforeRender = (_r, _s, cam) => { this.malla.matrixWorld.setPosition(new Vector3().setFromMatrixPosition(cam.matrixWorld)); };
  }
  poner(e: Entorno, m: Momento) { const c = CIELOS[e][m], u = this.malla.material.uniforms as Record<string, { value: Color }>; u.horizonte!.value.set(c.horizonte); u.cenit!.value.set(c.cenit); u.halo!.value.set(c.halo); (u.sol as unknown as { value: Vector3 }).value.copy(LUZ[m].sol); }
  liberar() { this.malla.geometry.dispose(); this.malla.material.dispose(); }
}
