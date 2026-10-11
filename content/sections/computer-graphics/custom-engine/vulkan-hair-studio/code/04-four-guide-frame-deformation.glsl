// Source: shaders/hair.mesh
// Selected implementation excerpt

vec3 frameDeform(vec3 local,vec3 Tr,vec3 Nr,vec3 Tc,vec3 Nc){
    Nr=safeNormalize(Nr-Tr*dot(Nr,Tr),vec3(1,0,0));
    vec3 Br=safeNormalize(cross(Tr,Nr),vec3(0,0,1)); Nr=safeNormalize(cross(Br,Tr),Nr);
    Nc=safeNormalize(Nc-Tc*dot(Nc,Tc),vec3(1,0,0));
    vec3 Bc=safeNormalize(cross(Tc,Nc),vec3(0,0,1)); Nc=safeNormalize(cross(Bc,Tc),Nc);
    return dot(local,Nr)*Nc+dot(local,Br)*Bc+dot(local,Tr)*Tc;
}

vec3 embeddedPoint(uint strandId,StrandDesc s,uint p){
    vec3 restP=restStrandPoint[strandId*GUIDE_POINTS+p].position.xyz;
    if(p==0u) return restP;
    vec3 q=vec3(0.0);
    for(uint k=0u;k<4u;++k){
        uint g=s.guides[k], idx=g*GUIDE_POINTS+p;
        vec3 gr=guideRest[idx].position.xyz, gc=guideCurrent[idx].position.xyz;
        vec3 Tr=guideTangent(g,p,false), Tc=guideTangent(g,p,true);
        vec3 deformed=gc+frameDeform(restP-gr,Tr,restFrame[idx].normal.xyz,Tc,currentFrame[idx].normal.xyz);
        q+=s.weights[k]*deformed;
    }
    float u=float(p)/float(GUIDE_POINTS-1u);
    return mix(restP,q,smoothstep(0.03,0.20,u));
}
