// Source: src/groom_builder.cpp
// Selected implementation excerpt

float sampleCutSurface(const CutSurface& cut,glm::vec2 eta) {
    const float u=saturate(0.5f*(eta.x/1.35f+1.0f));
    const float v=saturate(0.5f*(eta.y/1.35f+1.0f));
    const float iu=1.0f-u,iv=1.0f-v;
    const std::array<float,4> bu{iu*iu*iu,3.0f*u*iu*iu,3.0f*u*u*iu,u*u*u};
    const std::array<float,4> bv{iv*iv*iv,3.0f*v*iv*iv,3.0f*v*v*iv,v*v*v};
    float value=0.0f;
    for(uint32_t y=0;y<4u;++y) for(uint32_t x=0;x<4u;++x)
        value+=cut.controls[y*4u+x]*bu[x]*bv[y];
    return value;
}

float authoredEndU(const GroomBranch& branch,glm::vec2 eta,const WarpBlend& warp,
                   const FieldSample& field,uint32_t index,uint32_t seed,float globalLengthScale) {
    float u=sampleCutSurface(branch.cut,eta);
    u+=(2.0f*hash01(seed^index*0x27d4eb2du)-1.0f)*branch.cut.breakup;
    u*=std::max(0.55f,warp.lengthScale)*field.length*globalLengthScale;
    return std::clamp(u,branch.cut.minLength,1.0f);
}

glm::vec3 keyPointWorld(const GroomPlacement& placement,const SweepKey& key,glm::vec2 eta,float radialLiftD=0.0f) {
    const glm::vec3 radial=safeNorm(key.centerD,{0,1,0});
    return placement.point(key.centerD+key.axisUD*eta.x+key.axisVD*eta.y+radial*radialLiftD);
}
