/**
 * Refinado progresivo: con la cámara quieta promedia muchas pasadas con la luz levemente corrida. El resultado son
 * sombras suaves, oclusión ambiental y bordes limpios, sin costo mientras el usuario mueve la casa.
 */
import { HalfFloatType, LinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class Acumulador {
  base: WebGLRenderTarget;
  muestra: WebGLRenderTarget;
  private a: WebGLRenderTarget;
  private b: WebGLRenderTarget;
  private escena = new Scene();
  private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: Mesh;
  private suma = new ShaderMaterial({
    uniforms: { previo: { value: null }, nuevo: { value: null }, k: { value: 1 } }, vertexShader: VERT, blending: NoBlending, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D previo, nuevo; uniform float k; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(previo, vUv), min(texture2D(nuevo, vUv), vec4(12.)), k); }',
  });
  private salida = new ShaderMaterial({
    uniforms: { base: { value: null }, fina: { value: null }, k: { value: 0 } }, vertexShader: VERT, blending: NoBlending, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D base, fina; uniform float k; varying vec2 vUv;
      void main(){ vec4 c = mix(texture2D(base, vUv), texture2D(fina, vUv), k); float a = clamp(c.a, 0., 1.);
      gl_FragColor = vec4(c.rgb / max(a, 1e-3), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * a, a); }`,
  });

  constructor(msaa: number) {
    const rt = (samples: number, depthBuffer = true) => new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples, depthBuffer, minFilter: LinearFilter, magFilter: LinearFilter });
    this.base = rt(msaa); this.muestra = rt(0); this.a = rt(0, false); this.b = rt(0, false);
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.suma); this.quad.frustumCulled = false; this.escena.add(this.quad);
  }
  /** `k`: resolución del cuadro en movimiento. Lo que se refina con la cámara quieta siempre va completo. */
  tamano(w: number, h: number, k = 1) { this.base.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); for (const t of [this.muestra, this.a, this.b]) t.setSize(w, h); }
  private pasar(r: WebGLRenderer, m: ShaderMaterial, a: WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(a); r.render(this.escena, this.cam); r.setRenderTarget(null); }
  sumar(r: WebGLRenderer, n: number) {
    const u = this.suma.uniforms; u.previo!.value = this.a.texture; u.nuevo!.value = this.muestra.texture; u.k!.value = 1 / n;
    this.pasar(r, this.suma, this.b); [this.a, this.b] = [this.b, this.a];
  }
  mostrar(r: WebGLRenderer, k: number) { const u = this.salida.uniforms as { base: { value: Texture }; fina: { value: Texture }; k: { value: number } }; u.base.value = this.base.texture; u.fina.value = this.a.texture; u.k.value = k; this.pasar(r, this.salida, null); }
  liberar() { for (const t of [this.base, this.muestra, this.a, this.b]) t.dispose(); this.suma.dispose(); this.salida.dispose(); this.quad.geometry.dispose(); }
}
