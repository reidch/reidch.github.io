#version 450 core
layout(location=0) in vec4 particlePosition;
layout(location=1) in vec4 particleVelocity;
uniform mat4 view;
uniform mat4 projection;
uniform float radius;
flat out vec3 centerVS;
flat out vec3 velocityWS;
void main() {
    centerVS = (view * vec4(particlePosition.xyz,1)).xyz;
    velocityWS = particleVelocity.xyz;

    vec2 corner = vec2((gl_VertexID & 1) == 0 ? -1 : 1,
                       (gl_VertexID & 2) == 0 ? -1 : 1);
    float z = -centerVS.z;
    if (z + radius <= 0.1) { gl_Position = vec4(2,2,2,1); return; }
    float nearZ = max(z-radius, 0.1);
    float safeZ = max(z, 0.1);
    vec2 scale = vec2(projection[0][0], projection[1][1]);
    vec2 mid = scale * centerVS.xy / safeZ;
    vec2 extent = scale * radius / nearZ * (vec2(1) + abs(centerVS.xy)/safeZ);
    gl_Position = vec4(mid + corner*extent, 0, 1);
}
