#include "view.glsl"

out vec3 p;
void main() {
  p = vec3(gl_VertexID % 2 == 0 ? -400. : 400., gl_VertexID < 2 ? 13. : 228., LAKE);
  gl_Position = project(p);
}
