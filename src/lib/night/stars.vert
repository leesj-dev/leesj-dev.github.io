// 별. 크기에 맞춰 퍼지는 점으로 그린다.
#include "view.glsl"

layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aTone;
uniform vec4 uPosRange, uToneRange;
out vec3 tone;
out float spread;
void main() {
  vec2 p = mix(uPosRange.xy, uPosRange.zw, aPos), k = mix(uToneRange.xy, uToneRange.zw, aTone);
  float q = exp(k.x);
  gl_Position = project(vec3(p.x, 900., p.y));
  gl_Position.z = 0.;
  float own = (.50 + min(.62, q * .12)) * .000624 * uScale;
  spread = sqrt(own * own + .42 * .42);
  float beat = 1. + .45 * smoothstep(.5, 3., q) * sin(uTime * (1. + 2. * fract(p.x * .37)) + p.y);
  tone = vec3(.75 + .4 * k.y, .86 + .1 * k.y, 1.15 - .4 * k.y) * q * .62 * own * own /
         (spread * spread) * beat;
  gl_PointSize = spread * 6. + 1.;
  if (max(tone.g, tone.b) < .004) gl_Position = vec4(2, 2, 2, 1);
}
