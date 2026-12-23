// 열차의 창문과 전조등. 픽셀을 덮는 넓이를 직접 구해, 한 픽셀보다 적게 움직여도 가장자리가 튀지 않는다.
#include "view.glsl"

layout(location = 0) in vec3 aAt;
layout(location = 1) in vec2 aSize;
layout(location = 2) in vec3 aTone;
layout(location = 3) in vec2 aCorner;
uniform float uTrain;
out vec3 tone;
out vec2 at;
flat out vec2 size;
void main() {
  vec3 p = aAt + vec3(uTrain, 0, 0);
  float pixel = project(p).w / uScale;
  size = aSize / pixel;
  at = aCorner * (size + 1.);
  tone = aTone;
  gl_Position = project(p + vec3(at.x, 0, at.y) * pixel);
}
