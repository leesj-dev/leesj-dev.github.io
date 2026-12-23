// 산. 마지막 카메라 자리에서 그린 그림을 실제 거리에 세운다.
#include "view.glsl"
#include "ray.glsl"

uniform sampler2D tPlate;
uniform float uFar;
void main() {
  vec2 p = (at(uFar) - vec2(0, .9)) / (uFar - .95);
  p = vec2(p.x / 1.68 + .5, 1. - (p.y + .03) / .53);
  if (p.y < 0.) discard;
  vec4 c = texture(tPlate, clamp(p, .0005, .9995));
  o = vec4(pow(c.rgb, vec3(2.2)), c.a);
}
