// 피사계 심도. 가까운 풀과 꽃만 조금 흐려진다. 지평선 위는 계산하지 않는다.
#include "view.glsl"

in vec2 uv;
out vec4 o;
uniform sampler2D tScene;
uniform vec2 uSize;
uniform float uFocus, uAperture, uDoor, uMark;
// 문 앞에 난 풀은 uMark만큼 뺀 값이 들어 있다. 가장자리처럼 다른 값과 섞인 곳은 문까지의 거리로 본다.
float blur(float inv) {
  if (inv < 0.) inv = inv + uMark < 4. ? inv + uMark : uDoor;
  return min(abs(inv - uFocus) * uAperture * uScale * 1.18, uScale * .013);
}
void main() {
  vec4 c = texture(tScene, uv);
  float e = (uv.y * 2. - 1.) * uHalf.y, down = -(uTurn.y + e * uTurn.x) / (uTurn.x - e * uTurn.y);
  float most = max(c.a, down / max(.12, uEye.z - .45)),
        radius = max(down < -.01 ? 0. : blur(most), blur(0.));
  if (radius < .5) {
    o = c;
    return;
  }
  float own = blur(c.a), total = 1., taps = ceil(clamp(radius * 4., 14., 48.));
  vec3 sum = c.rgb;
  for (int i = 0; i < int(taps); i++) {
    float r = radius * sqrt((float(i) + .5) / taps), a = float(i) * 2.39996;
    vec4 s = texture(tScene, uv + vec2(cos(a), sin(a)) * r / uSize);
    float size = blur(s.a);
    if (s.a < c.a) size = min(size, own * 2.);
    sum += mix(sum / total, s.rgb, smoothstep(r - 1.6, r + 1.2, size));
    total += 1.;
  }
  o = vec4(sum / total, c.a);
}
