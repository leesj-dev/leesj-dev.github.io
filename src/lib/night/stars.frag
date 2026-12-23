precision highp float;
in vec3 tone;
in float spread;
out vec4 o;
void main() {
  vec2 d = (gl_PointCoord - .5) * (spread * 6. + 1.);
  o = vec4(tone * exp(-dot(d, d) / (2. * spread * spread)), 0);
}
