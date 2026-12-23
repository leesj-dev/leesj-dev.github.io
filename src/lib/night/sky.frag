// 하늘. 완만한 명암은 식으로 계산하므로 압축에 따른 띠가 없다.
#include "view.glsl"
#include "ray.glsl"

uniform sampler2D tMilky;
uniform vec3 uMilky;
float s(float a, float b, float v) {
  return smoothstep(a, b, v);
}
float m(vec2 p, float k) {
  float q = texture(tMilky, vec2(p.x, (clamp(1. - p.y, .001, .999) + k) / 3.)).r;
  return q * q;
}
void main() {
  vec2 p = at(900.);
  p = vec2(p.x / 2300. + .5, (p.y + 60.) / 1437.);
  float v = clamp(p.y, 0., 1.);
  vec3 top = vec3(.006, .013, .045), mid = vec3(.018, .05, .125), low = vec3(.055, .13, .20),
       hor = vec3(.23, .30, .33);
  vec3 c = mix(hor, low, s(0., .13, v));
  c += (mid - c) * s(.05, .42, v);
  c += (top - c) * s(.35, 1., v);
  c *= .9 + .2 * m(p, 2.) * uMilky.z;
  c += m(p, 0.) * uMilky.x * vec3(.13, .15, .24) + m(p, 1.) * uMilky.y * vec3(.40, .22, .15);
  o = vec4(c * .62, 0);
}
