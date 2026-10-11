// Source: src/groom_builder.cpp
// Selected implementation excerpt

Nearest4 findNearestGuides(const RestStrandCpu& s,
                           const std::vector<SimulationGuideCpu>& guides,
                           const std::vector<std::vector<uint32_t>>& grid) {
    const GridCoord c=gridCoord(s.designRoot);
    Nearest4 out;
    uint32_t compatible=0u;
    auto consider=[&](uint32_t gid){
        const auto& g=guides[gid];
        if(s.topology!=g.topology || s.contactGroupTag!=g.contactGroupTag) return;
        ++compatible;
        const float score=materialBindingScore(s,g);
        const float rootDist=glm::length(s.root-g.root);
        for(int k=0;k<4;++k) if(score<out.score[k]) {
            for(int q=3;q>k;--q) { out.score[q]=out.score[q-1]; out.id[q]=out.id[q-1]; out.rootDistance[q]=out.rootDistance[q-1]; }
            out.score[k]=score; out.id[k]=gid; out.rootDistance[k]=rootDist; break;
        }
    };

    // Scan annuli instead of building a temporary candidate vector for every
    // one of the 110k fibers. This removes another dense-build allocation hot
    // spot while preserving the same material-space locality.
    for(int r=0;r<=6 && out.score[3]>=1e8f;++r) {
        for(int dy=-r;dy<=r;++dy) for(int dx=-r;dx<=r;++dx) {
            if(r>0 && std::abs(dx)!=r && std::abs(dy)!=r) continue;
            const int yy=c.y+dy; if(yy<0||yy>=int(kGridTheta)) continue;
            int xx=(c.x+dx)%int(kGridPhi); if(xx<0) xx+=int(kGridPhi);
            const auto& cell=grid[uint32_t(yy)*kGridPhi+uint32_t(xx)];
            for(uint32_t gid:cell) consider(gid);
        }
    }
    if(out.score[3]>=1e8f) for(uint32_t gid=0;gid<guides.size();++gid) consider(gid);
    if(out.score[0]>=1e8f) throw std::runtime_error("No primary-clump-compatible Simulation Guide found");
    for(int k=1;k<4;++k) if(out.score[k]>=1e8f) { out.id[k]=out.id[0]; out.score[k]=out.score[0]; out.rootDistance[k]=out.rootDistance[0]; }
    (void)compatible;
    return out;
}

std::array<float,4> guideWeights(const Nearest4& n) {
    std::array<float,4> w{};
    const float sigma=std::max(0.010f,0.72f*n.score[3]+0.004f);
    float sum=0.0f;
    for(int k=0;k<4;++k) { const float x=n.score[k]/sigma; w[k]=std::exp(-0.5f*x*x); sum+=w[k]; }
    if(sum<1e-8f) return {1,0,0,0};
    for(float& x:w) x/=sum;
    return w;
}
