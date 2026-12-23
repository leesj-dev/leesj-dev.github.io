// 호수. 뒤집어 그린 풍경을 잔물결만큼 어긋나게 비춘다. 멀어서 구분되지 않는 물결은 흐림으로 바꾼다.
#include "view.glsl"
#include "noise.glsl"

in vec3 p;
out vec4 o;
uniform sampler2D tMirror;
uniform vec2 uSize;
void main() {
  vec3 v = p - uEye;
  float far = length(v), up = -v.z / far;
  float foot = far * far / (uEye.z - LAKE) / uScale;
  vec2 q = vec2(p.x * .55, p.y * 1.43) + uTime * vec2(.05, -.22);
  float slope = 0., side = 0., blur = .0034, a = .010;
  for (int i = 0; i < 4; i++) {
    float f = exp2(float(i)), keep = 1. - smoothstep(.25, .9, foot * 1.43 * f);
    vec2 r = q * f + float(i) * 17.3;
    if (keep > 0.) {
      float n = noise(r);
      slope += keep * a * .95 * (noise(r + vec2(0, .35)) - n);
      side += keep * a * .5 * (noise(r + vec2(.35, 0)) - n);
    }
    blur += (1. - keep) * a * a * 4.2;
  }
  blur = sqrt(blur * blur + blur * .0022);
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 per = .5 / uHalf;
  vec3 c = vec3(0);
  float total = 0.;
  for (int i = -12; i <= 12; i++) {
    float k = float(i) / 5.5, g = exp(-.5 * k * k);
    c += g * texture(tMirror, uv + vec2(2. * side * up, 2. * slope + k * blur) * per).rgb;
    total += g;
  }
  float f = .036 + .964 * pow(1. - up, 5.);
  o = vec4(c / total * f + vec3(.004, .010, .018) * AMBIENT * (1. - f) + vec3(.0002, .0004, .0007),
           1. / dot(v, vec3(0, uTurn)));
}
