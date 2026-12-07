#version 450 core
in vec2 uv;
layout(location=0) out vec4 result;
layout(binding=0) uniform sampler2D surface;
uniform vec2 direction;
uniform float rangeSigma;
void main() {
    vec4 c = texture(surface, uv);
    if(c.x <= 0.0) { result = vec4(0); return; }
    vec4 sum = vec4(0);
    float total = 0;
    for(int i=-5; i<=5; ++i) {
        vec4 s = texture(surface, uv+float(i)*direction);
        if(s.x <= 0.0) continue;
        float dz = (s.x-c.x)/rangeSigma;
        float w = exp(-float(i*i)/12.5 - 0.5*dz*dz);
        sum += w*s;
        total += w;
    }
    result = sum/max(total,0.0001);
}
