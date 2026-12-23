// 색 보정. 노출을 맞추고 Blender의 AgX 변환표를 거친다.
#include "view.glsl"

in vec2 uv;
out vec4 o;
uniform sampler2D tScene;
uniform sampler3D tLut;
uniform float uExposure, uMist;
vec3 lin(vec2 p) {
  // 문을 막 나설 때까지는 방 안의 안개를 지나며 뿌옇게 보인다.
  vec2 e = (p * 2. - 1.) * uHalf;
  vec3 d = vec3(e.x, uTurn.x - e.y * uTurn.y, uTurn.y + e.y * uTurn.x);
  float size = length(d);
  float pass = exp(-uMist * size / d.y);
  vec3 glow = SUN * .0495 / pow(1.2025 - .9 * dot(d / size, TO_SUN), 1.5) + vec3(.02, .04, .07);
  vec3 c = mix(glow, texture(tScene, p).rgb, pass);
  return pow(texture(tLut, clamp((log2(max(c, 1e-4) * exp2(uExposure)) + 10.) / 15., 0., 1.) *
                                   (31. / 32.) +
                               .5 / 32.)
                 .rgb,
             vec3(2.2));
}
