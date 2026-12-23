// 꽃. part는 줄기(0), 꽃잎(1), 꽃술(2)이다.
#include "view.glsl"
#include "leaf.glsl"

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aNormal;
layout(location = 2) in vec3 iPos;
layout(location = 3) in vec4 iTurn;
uniform vec3 uVertLow, uVertHigh, uPosLow, uPosHigh;
uniform vec4 uTurnLow, uTurnHigh;
out vec3 tone;
out float w;
void main() {
  vec4 k = mix(uTurnLow, uTurnHigh, iTurn);
  vec3 c = cos(k.xyz), s = sin(k.xyz);
  mat3 m = mat3(c.z, s.z, 0, -s.z, c.z, 0, 0, 0, 1) * mat3(c.y, 0, -s.y, 0, 1, 0, s.y, 0, c.y) *
           mat3(1, 0, 0, 0, c.x, s.x, 0, -s.x, c.x);
  vec3 at = mix(uPosLow, uPosHigh, iPos), q = mix(uVertLow, uVertHigh, aPos);
  vec3 p = m * q * k.w;
  float gust =
      sin(uTime * 1.1 + at.x * .8 + at.y * .5) * .6 + sin(uTime * 1.9 + at.x * 3.1 + at.y) * .4;
  p.xy += vec2(.05, .012) * gust * p.z * p.z * 2.;
  float z = p.z;
  p += at;
  vec3 n = normalize(m * aNormal.xyz), view = normalize(uEye - p);
  float part = aNormal.w * 127.;
  float depth = max(0., .30 - z), sun = exp(-depth * 10.) * open(p),
        sky = exp(-depth * 4.) * smoothstep(-.6, 1.6, p.y);
  if (part < .5)
    tone = leaf(n, view, vec3(.022, .040, .026), vec3(.040, .078, .040), .5, sun * .6, sky, .004);
  else if (part < 1.5)
    tone = leaf(n, view, vec3(.80, .82, .86), vec3(.85, .86, .92), .42, sun * .7, sky, .004);
  else
    tone = leaf(n, view, vec3(.85, .50, .03), vec3(.5, .28, .01), .3, sun * 1.1, sky, .002);
  gl_Position = project(p);
  w = gl_Position.w;
}
