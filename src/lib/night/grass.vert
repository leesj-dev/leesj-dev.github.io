// 풀 한 가닥. 바람에 흔들리고 아래로 갈수록 어둡다.
#include "view.glsl"
#include "leaf.glsl"

layout(location = 0) in vec2 aAt;
layout(location = 1) in vec3 aPos;
layout(location = 2) in vec4 aShape;
layout(location = 3) in vec4 aTone;
out vec3 tone;
out float w;
uniform float uMark;
void main() {
  float t = aAt.x, h = aShape.x * .5, wide = aShape.y * .04, lean = aShape.z * .6,
        yaw = aShape.w * 6.2832;
  vec2 d = vec2(cos(yaw), sin(yaw)), side = vec2(-d.y, d.x);
  float dist = length(aPos - uEye);
  wide = max(wide, .8 * dist / uScale);
  float gust = sin(uTime * 1.1 + aPos.x * .8 + aPos.y * .5) * .6 +
               sin(uTime * 2.3 + aPos.x * 2.1 - aPos.y * 1.3) * .25;
  vec2 tilt = (aTone.yz - .5) * .24 + vec2(.05, .015) * gust * t;
  float r = lean * t * t * h, z = h * (t - .28 * lean * t * t);
  vec3 p = aPos + vec3(d * r + tilt * z + side * aAt.y * wide * .5 * (1. - pow(t, 1.6)), z);
  // 문짝보다 방 쪽에 난 풀은 문을 뚫지 않고 그 앞에서 휜다.
  vec2 back = vec2(uLeaf.y, -uLeaf.x), hinge = vec2(-.486, .115);
  float gap = dot(aPos.xy - hinge, back);
  bool front = uMark > 0. && gap > 0. && gap < .45 * smoothstep(.05, .4, uLeaf.x) &&
               dot(aPos.xy - hinge, uLeaf) < 1.05;
  if (front) p.xy += back * max(0., .012 - dot(p.xy - hinge, back));
  vec3 along = normalize(vec3(d * 2. * lean * t + tilt, 1. - .56 * lean * t)),
       n = normalize(cross(vec3(side, 0), along)), view = normalize(uEye - p);
  // 풀 사이로 내려갈수록 빛이 줄어든다.
  float depth = max(0., .30 - z);
  float seen = open(front ? p + vec3(back * .05, 0) : p), sun = exp(-depth * 13.) * seen,
        sky = exp(-depth * 5.) * smoothstep(-.6, 1.6, p.y) * mix(.3, 1., seen);
  vec3 c = mix(vec3(.022, .040, .026), vec3(.016, .034, .028), aTone.x),
       through = mix(vec3(.040, .078, .040), vec3(.055, .080, .050), aTone.w);
  tone = leaf(n, view, c, through, .5, sun * .95, sky, .0075);
  gl_Position = project(p);
  w = gl_Position.w;
  // 투명도에 표시해 두어 room.frag가 문을 이 풀의 뒤에 그리게 한다.
  if (front) w = 1. / (1. / w - uMark);
}
