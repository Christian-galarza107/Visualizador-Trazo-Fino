/** La bruma se mide desde el centro de la escena y no desde la cámara: alejarse no empaña la casa. */
import { ShaderChunk } from 'three';
const VIEJO = 'vFogDepth = - mvPosition.z;';
if (ShaderChunk.fog_vertex.includes(VIEJO)) ShaderChunk.fog_vertex = ShaderChunk.fog_vertex.replace(VIEJO, `vec4 pNiebla = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
	pNiebla = instanceMatrix * pNiebla;
	#endif
	vFogDepth = length( ( modelMatrix * pNiebla ).xz );`);
export const BRUMA = { cerca: 24, lejos: 86 };
