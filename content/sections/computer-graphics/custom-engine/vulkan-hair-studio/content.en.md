I wanted to make hairstyles directly shapeable as three-dimensional designs: a deliberate silhouette, coherent locks with volume, flexible motion around a character, and fine highlights that respond to changing light. Each of these qualities lives at a different scale. A compact set of controls can describe the overall hairstyle; representative strands can carry most of its motion; thousands of fine fibers are still needed to produce the final image.

I built **From Style to Strands** as an interactive hair studio in **C++ and Vulkan**, using compute and mesh shaders throughout the GPU pipeline. Structured style controls generate **110,000 render strands**. **1,600 guide strands** drive the physical motion, which is reconstructed across the full groom. Wind, character contact, collective lock interaction, subpixel visibility and directional reflection complete the system. The editor includes **28 parameterized hairstyle presets** and controls for shaping, material appearance and lighting.

## Shaping the hairstyle before generating the fibers

Construction begins at the scalp. Follicles are sampled in a canonical scalp domain and attached to the character mesh through triangle barycentric coordinates. These bindings give each root a stable spatial identity, which can be reused for regional styling, editing and simulation-guide selection.

I describe each major hair section using a **StyleCurve** and a sequence of swept cross-sections. Each cross-section contains a center and two local axes. The center specifies where the hair mass travels; the axes determine its width, depth and orientation. Sampling different positions within the sections creates related strand trajectories, smoothed using centripetal Catmull–Rom interpolation. A small number of cross-section edits can therefore reshape an entire section of hair.

The next level is the lock structure. **Primary clumps** establish the major locks, while **secondary clumps** organize finer groups within them. Attraction varies from root to tip, allowing a lock to stay compact near the scalp, form a wave through its middle and open at the ends. A **4 × 4 Bézier Cut Surface** controls strand termination continuously across the section, producing layers, bangs and bob silhouettes. Waves, curls, frizz and flyaways add the fine detail seen at closer range.

These same parameters power the interactive editor: parting, flow, length, root lift, volume, clump shape and local texture can all be adjusted directly. The density field also influences local fiber properties and represented volume; the current configuration retains a fixed allocation of 110,000 render strands.

## Moving dense hair with a small guide system

Nearby fibers share much of their motion. When a lock bends, its strands move together while keeping their individual curls and offsets. I use that correlation to concentrate the dynamic degrees of freedom in a smaller set of representative guides.

Each render strand stores **20 rest-shape samples**. The system selects **1,600 guides**, each with 20 dynamic nodes, giving **32,000 simulated position nodes**. Applying the same sampling to all 110,000 strands would involve 2.2 million position nodes. The complete fiber geometry remains available for rendering.

Guide selection takes account of scalp location, path direction, hairstyle topology and primary-clump identity. Every render strand is bound to **four structurally compatible guides**. After simulation, their displacements and transported local frames reconstruct the dense strands. The local offsets rotate with the guide frames, carrying authored curls, lock width and internal layering through the motion. A short blend near the root preserves the follicle attachment.

## Expressing flexible motion as GPU constraints

A guide is a chain of connected nodes. Each physics step applies gravity, damping and aerodynamic forces, predicts positions, and projects stretch and bend constraints. Stretch maintains segment rest lengths; bend controls the angles between adjacent segments. Compliance parameters determine how much each constraint can yield. The solver advances at a **fixed simulation timestep of 1/120 s**, using grouped iterations to resolve coupled constraints.

Wind is represented as a spatial air-velocity field, with directional flow, fan-like sources, vortices and time-varying gusts. The component of relative air velocity perpendicular to the strand tangent drives most of the lateral response. An estimate of surrounding hair volume reduces exposure for strands sheltered inside a dense lock.

Character contact starts with a geometric quantity: the signed distance from a strand node to the body surface. A **signed distance field (SDF)** is constructed from the character collision mesh using a BVH. Its distance and gradient provide penetration tests and outward contact directions. During groom construction, a smooth contact correction is applied across each primary-clump group. During motion, the GPU handles projection, friction and damping using the same character geometry.

## Giving neighboring locks volume and support

Guide constraints describe length and bending along a strand. Collective fullness also depends on how neighboring locks share space. A **48 × 48 × 48 Eulerian grid** approximates this interaction by receiving the represented volume and momentum of guide samples.

The grid estimates local occupancy and velocity, then applies a pressure-like separating response where hair becomes overly concentrated. Velocity changes are transferred back to the guides, mainly in directions transverse to each strand. The transfer combines **FLIP-style velocity increments with an 8% PIC blend**, retaining individual lock motion while damping grid-scale jitter. This gives neighboring locks a shared response when they gather around shoulders, separate or move under wind.

## From strand geometry to screen pixels

The physics system moves guides; the renderer reconstructs the fine fibers. A Vulkan **task shader** culls strand clusters against the view frustum and chooses **9, 17 or 33 longitudinal samples** according to their projected size. A **mesh shader** then reconstructs centerlines and expands them into thin ribbons with physical fiber width and root-to-tip taper.

Hair fibers can be thinner than a pixel, making coverage part of the rendering problem. With **per-sample MSAA visibility**, each covered sample records position, tangent and a cross-fiber coordinate. The shading pass uses these values to recover the visible cylindrical surface normal. Geometry determines how much of a pixel is covered; incoming light and the material determine the radiance of that covered area.

## Computing hair color and highlights from light

A hair color parameter describes how a fiber responds to illumination. The visible result also depends on where the light arrives from, how the surface is oriented, where the viewer is located and how much light is blocked by other fibers. I organize the dominant shading around two reflected-light components.

**Pigmented Body Reflection** supplies the broad colored response. Custom RGB or melanin controls determine the material appearance, while incoming and outgoing directions, Fresnel factors and the surface orientation shape its light-and-dark variation. **Anisotropic GGX** produces the elongated dielectric highlights characteristic of fibers. Roughness along and across the strand controls highlight width; refractive index and cuticle tilt affect its strength and placement. The highlight bands move coherently as the light, camera or strand direction changes.

Direct sources are represented as finite angular disks, and the environment is approximated by directional soft-light lobes. The shader samples incoming directions, using GGX importance sampling to resolve narrow highlights. Each sampled contribution depends on incident radiance, material reflection, visibility and the angle to the surface.

Two auxiliary representations account for light traveling through the groom. **Deep Opacity Maps** estimate direct-light transmittance, while a **64³ extinction grid** uses directional cumulative sweeps to approximate optical depth. A secondary model adds TT/TRT-style internal transmission and reflection paths. Surface body reflection and anisotropic highlights remain the dominant appearance terms, with internal transport adding further depth and translucency.

## Engineering for interactive creation

The studio supports preset switching, scalp-local grooming, lock shaping, color and material editing, and interactive wind and lighting controls. An edit changes the procedural style representation, then refreshes derived strand geometry, guide bindings, contact data and GPU resources according to their dependencies.

Each representation is updated at the frequency it needs: hairstyle construction follows authoring changes, guide motion advances at fixed simulation steps, and dense reconstruction and lighting respond to rendered frames. Stable root identities, topology groups and caches retain intermediate results whenever their inputs remain valid. Diagnostic views expose body reflection, highlights, shadow transmittance, internal transport, collision clearance and guide-binding state, making each stage observable during development.

From swept cross-sections to guide constraints and strand-level reflected light, the system connects distinct computational scales through shared geometric correspondence. That connection lets hairstyle design, GPU simulation and rendering work together in one interactive workflow.
