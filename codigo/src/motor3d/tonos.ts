import { CustomToneMapping, ShaderChunk } from 'three';
/**
 * Mapeo de tonos propio: comprime solo las altas luces y respeta los colores del catálogo.
 * (El "Neutral" de three.js resta el canal menor en las sombras: el negro viraba a azul y la madera a naranja.)
 */
const PROPIO = `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  const float inicio = 0.74; const float d = 1.0 - inicio;
  float pico = max( color.r, max( color.g, color.b ) );
  if ( pico < inicio ) return color;
  float nuevo = 1.0 - d * d / ( pico + d - inicio );
  color *= nuevo / pico;
  float g = 1.0 - 1.0 / ( 0.2 * ( pico - nuevo ) + 1.0 );
  return mix( color, vec3( nuevo ), g );
}`;
const BASE = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
if (!ShaderChunk.tonemapping_pars_fragment.includes(BASE) && !ShaderChunk.tonemapping_pars_fragment.includes(PROPIO)) throw new Error('three.js cambió su mapeo de tonos: revisar tonos.ts');
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(BASE, PROPIO);
export const TONOS = CustomToneMapping;
