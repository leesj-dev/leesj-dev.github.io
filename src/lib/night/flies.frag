precision highp float;
in vec3 tone;
in float radius, inv;
out vec4 o;
uniform sampler2D tScene;
uniform vec2 uSize;
void main() {
  float d = length(gl_PointCoord - .5) * (radius * 2. + 2.),
        open = 1. - smoothstep(1.02, 1.06, texture(tScene, gl_FragCoord.xy / uSize).a / inv);
  o = vec4(tone * open * smoothstep(radius * 1.12 + .6, radius * .72 - .6, d), 0);
}
