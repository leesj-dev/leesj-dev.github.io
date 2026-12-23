// 마무리. scripts/intro/grade.py와 같은 빛 번짐과 비네팅을 더하고, 띠가 보이지 않도록 잡음을 섞는다.
#include "grade.glsl"
#include "noise.glsl"

uniform sampler2D tGlowA, tGlowB, tGlowC;
uniform vec2 uCrop;
void main() {
  vec3 c = lin(uv), g = texture(tGlowA, uv).rgb * .55 + texture(tGlowB, uv).rgb * .35 +
                        texture(tGlowC, uv).rgb * .22;
  c = 1. - (1. - c) * (1. - clamp(g, 0., 1.));
  vec2 p = (uv * 2. - 1.) * uCrop;
  c *= 1. - .20 * clamp(p.x * p.x * .8 + p.y * p.y * .6 - .35, 0., 1.);
  float n = hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 91.7) - 1.;
  o = vec4(pow(c, vec3(1. / 2.2)) + n * 1.4 / 255., 1);
}
