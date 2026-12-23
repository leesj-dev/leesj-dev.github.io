// 빛이 번질 만큼 밝은 곳만 골라 1/4 크기로 줄인다.
#include "grade.glsl"

uniform vec2 uSize;
void main() {
  vec3 c = vec3(0);
  for (int i = 0; i < 4; i++)
    c += clamp((lin(uv + (vec2(i % 2, i / 2) * 2. - 1.) / uSize) - .30) * 1.6, 0., 1.);
  o = vec4(c / 4., 1);
}
