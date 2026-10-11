// Source: shaders/hair_surface_brdf.glsl
// Selected implementation excerpt

vec3 vhSampleHairGgxHalfVector(vec3 N,vec3 T,vec2 xi){
    vec3 X,Y;float ax,ay;vhSpecFrame(N,T,X,Y,ax,ay);
    float phi=atan(ay*sin(2.0*VH_PI*xi.x),ax*cos(2.0*VH_PI*xi.x));
    float cp=cos(phi),sp=sin(phi);
    float alpha2=1.0/(cp*cp/(ax*ax)+sp*sp/(ay*ay));
    float tan2=alpha2*xi.y/max(1.0-xi.y,1e-6);
    float inv=sqrt(1.0+tan2);
    return normalize((sqrt(tan2)/inv)*(cp*X+sp*Y)+(1.0/inv)*N);
}

// Microfacet NDF importance-weighted contribution. The explicit BRDF D and
// the sampling PDF D*(N.H)/(4*V.H) cancel algebraically, avoiding a very
// high-variance specular estimator under narrow anisotropic roughness.
float vhHairSpecImportanceWeight(vec3 L,vec3 V,vec3 N,vec3 T,vec3 H){
    float NoL=dot(N,L),NoV=dot(N,V),NoH=dot(N,H),VoH=dot(V,H);
    if(NoL<=0.0 || NoV<=0.0 || NoH<=0.0 || VoH<=0.0) return 0.0;
    vec3 X,Y;float ax,ay;vhSpecFrame(N,T,X,Y,ax,ay);
    float G=1.0/(1.0+vhAnisoLambda(N,X,Y,L,ax,ay)+vhAnisoLambda(N,X,Y,V,ax,ay));
    float F=vhSchlickScalar(VoH,vhFiberF0());
    return F*G*VoH/max(NoV*NoH,1e-5);
}
