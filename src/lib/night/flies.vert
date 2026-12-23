// 반딧불. 초점이 흐려지는 만큼 큰 원으로 번진다.
#include "view.glsl"

layout(location = 0) in vec4 aFly;
uniform float uFocus, uAperture;
out vec3 tone;
out float radius, inv;
void main() {
  float k = aFly.x * 7. + aFly.y * 3.;
  vec3 p = aFly.xyz + vec3(.16 * sin(uTime * .5 + k), .1 * cos(uTime * .37 + k * 2.),
                           .07 * sin(uTime * .8 + k * 3.)) *
                          step(.001, uTime);
  gl_Position = project(p);
  float w = gl_Position.w;
  inv = 1. / w;
  float own = aFly.w * inv * uScale;
  radius = max(.7, length(vec2(own, abs(inv - uFocus) * uAperture * uScale)));
  float beat = uTime > 0. ? .45 + .55 * sin(uTime * (.7 + fract(k)) + k) : 1.;
  tone = vec3(1, .55, .13) * 16. * own * own / (radius * radius) * max(.08, beat);
  gl_PointSize = radius * 2. + 2.;
  gl_Position.z = 0.;
}
