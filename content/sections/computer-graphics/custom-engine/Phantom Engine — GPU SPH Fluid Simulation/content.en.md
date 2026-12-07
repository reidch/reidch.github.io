# GPU SPH Fluid Simulation

## 1. Objective

The objective is to build an interactive particle-based fluid simulator that connects numerical fluid dynamics, parallel GPU computation and real-time water rendering. The same particle state can be inspected through velocity visualisation or rendered as a transparent liquid surface. The simulation also supports a movable spherical obstacle and runtime changes in fluid volume.

The implementation uses C++17, OpenGL 4.5 and GLSL compute shaders. It starts with 500,000 particles and supports up to one million without restarting the simulation.

## 2. Mathematical Principles

### 2.1 SPH approximation and smoothing kernel

Smoothed Particle Hydrodynamics (SPH) is a Lagrangian method: instead of storing fluid quantities on a fixed Eulerian grid, it follows particles carrying mass, position and velocity. A continuous field A is approximated by a weighted sum over neighbouring particles. Here mⱼ and ρⱼ denote particle mass and density, xⱼ its position, r the interparticle distance and h the support radius. The implementation uses the compact-support three-dimensional Poly6 kernel for density and its gradient for pressure.

```text
A(x) ≈ Σⱼ (mⱼ / ρⱼ) Aⱼ W(|x − xⱼ|, h)

W(r,h) = 315/(64πh⁹) · (h² − r²)³,  0 ≤ r < h
W(r,h) = 0,                            r ≥ h
```

### 2.2 Density and pressure

Density is reconstructed by summing mass-weighted kernel contributions, including the particle itself. A non-negative linear equation of state converts density excess into pressure. The rest density ρ₀ is the reference value and k controls pressure stiffness. This is a weakly compressible approximation rather than an exact incompressibility constraint. A wall contribution is added in the actual density pass (Section 3.2).

```text
ρᵢ = Σⱼ mⱼ W(|xᵢ − xⱼ|, h)
Pᵢ = max(0, k(ρᵢ − ρ₀))
```

### 2.3 Pressure, viscosity and external forces

The pressure force uses a symmetric pairwise expression to resist compression. The viscosity force reduces relative velocities using a compact-support viscosity weight L. Both sums below exclude the particle itself and only include neighbours with r < h. Gravity and solid boundary forces complete the force balance. The implementation uses equal particle masses, but the expressions show the mass factors explicitly.

```text
∇ᵢWᵢⱼ = −945/(32πh⁹) · (h² − r²)² (xᵢ − xⱼ)
L(r,h) = 45/(πh⁶) · (h − r)

Fᵢᵖ = −Σⱼ mᵢmⱼ (Pᵢ/ρᵢ² + Pⱼ/ρⱼ²) ∇ᵢWᵢⱼ
Fᵢᵛ = μ Σⱼ mᵢmⱼ · 2/(ρᵢ + ρⱼ) · (vⱼ − vᵢ) L(r,h)

mᵢ aᵢ = Fᵢᵖ + Fᵢᵛ + mᵢg + Fᵢʷᵃˡˡ + Fᵢˢᵖʰᵉʳᵉ
```

### 2.4 Time integration

The resulting force determines acceleration. Semi-implicit Euler updates velocity before position, so the position update uses the new velocity. Container contact is resolved after integration on each coordinate axis. This integrator is inexpensive, but its stability remains dependent on the time step and pressure stiffness.

```text
vⁿ⁺¹ = vⁿ + Δt aⁿ
xⁿ⁺¹ = xⁿ + Δt vⁿ⁺¹
```

## 3. Technical Details

### 3.1 GPU implementation of the SPH solver

A uniform spatial grid is used for neighbour search, not for solving the fluid equations. The grid cell size equals the smoothing radius, so only the surrounding 27 cells need to be inspected before the exact distance test.

```text
cell = floor(x / cellSize)
ID = cell.x + Nx (cell.y + Ny cell.z)
offset[c] = Σₖ₍ₖ < c₎ count[k]
```

Each simulation step follows this data flow:

1. Compute particle cell IDs and count particles per cell.
2. Use a hierarchical GPU prefix sum to calculate cell offsets.
3. Reorder particle data into contiguous cell ranges.
4. Evaluate density, including wall compensation, and then pressure.
5. Accumulate pressure, viscosity, gravity and contact forces.
6. Integrate particle velocities and positions and resolve container collisions.

The compute passes communicate through shader storage buffer objects (SSBOs). The prefix sum stays on the GPU, avoiding the earlier CPU readback for grid offsets. Buffers are allocated for the maximum particle count; compute dispatch and bounds checks use the active count. New particles are inserted and existing ones are subsampled on the GPU when the user changes the count.

| Parameter | Value |
|---|---:|
| Default / maximum particles | 500,000 / 1,000,000 |
| Particle count increment | 50,000 |
| Grid / work-group size | 64 × 64 × 64 / 256 |
| Mass / rest density | 1.0 / 4.0 |
| Kernel radius / pressure stiffness | 1.0 / 400 |
| Viscosity / time step | 0.08 / 0.003 |
| Surface rendering radius | 0.4 |

### 3.2 Boundary conditions and solid interaction

**Wall-density compensation.** Near a solid wall, part of the kernel support lies outside the fluid domain. Without compensation, density is underestimated and particles can accumulate in an unnaturally flat layer. For a planar wall at distance d, integrating the Poly6 kernel over the missing portion of its support gives the fraction B. The implementation combines the three nearest face contributions through a product approximation at edges and corners. A corresponding inward pressure term uses the gradient of the missing fraction. This avoids explicit boundary particles and their neighbour-search cost.

```text
q = clamp(d/h, 0, 1)
B(q) = 1/2 − (315/256)(q − 4q³/3 + 6q⁵/5 − 4q⁷/7 + q⁹/9)
ρwall ≈ ρ₀ [1 − (1 − B(qx))(1 − B(qy))(1 − B(qz))]
```

**Free-slip container collision.** When a particle crosses a container face, its position is clamped to the permitted interval and only the outward normal velocity is corrected. The tangential component is preserved, rather than repeatedly damped. The restitution coefficient e is 0.1; very small outward contact velocities are set to zero.

```text
vₙ = (v · n)n
vₜ = v − vₙ
v' = vₜ − e vₙ
```

**Movable sphere.** The sphere uses a normal penalty force proportional to penetration δ, with damping only when the relative normal velocity is approaching the surface. The tangential damping and external drag field are disabled to reduce artificial adhesion. The sphere centre is c, its radius is R, its velocity is vs, and n is the outward unit normal. The interaction is one-way: the user moves the sphere and the fluid responds, but the fluid does not update the sphere's dynamics.

```text
δ = R + rparticle − |x − c|
vrel = v − vs
Fcontact = [ks δ + cs max(0, −vrel · n)] n    (δ > 0)
```

**Temporal and numerical behaviour.** A spatially varying initial velocity generates bulk motion, waves and wall impacts. Density denominators are protected against zero, and non-finite states are handled during integration. The fixed time step supports up to two physics substeps per rendered frame, with the control sphere advanced on the same simulation time scale. This improves the motion rate without guaranteeing real-time physical playback or unconditional stability.

### 3.3 Screen-space water surface reconstruction

Directly drawing particles leaves visible gaps and sphere boundaries. The renderer instead reconstructs the visible liquid surface from screen-space depth, without extracting a triangle mesh.

1. Render the background and solid geometry into colour and depth textures.
2. Render camera-facing particle sprites using analytic ray–sphere intersection; store the nearest view-space depth and the full particle velocity vector.
3. Accumulate visible ray chord lengths in a separate thickness buffer with additive blending and solid-depth clipping.
4. Apply separable bilateral filtering to smooth depth and velocity while retaining depth discontinuities.
5. Recover view-space positions from depth and compute normals from neighbouring position differences.
6. Composite the water over the scene with reflection, approximate refraction, absorption and highlights.

The shading uses Schlick Fresnel reflectance with F₀ = 0.0204, a water refractive index of approximately 1.333 and Beer–Lambert transmittance T for estimated optical thickness d. Here p is the reconstructed surface position, V is the viewing direction and σ is the RGB absorption coefficient.

```text
n = normalize(∂p/∂u × ∂p/∂v)
F = F₀ + (1 − F₀)(1 − clamp(n · V, 0, 1))⁵
T = exp(−σ d)
```

Half-resolution surface reconstruction is the default performance mode; full resolution is available when finer detail is preferred. The background remains at full resolution.

### 3.4 Velocity visualisation and local whitewater

The diagnostic particle mode maps speed to a blue–cyan–yellow–red ramp. The natural water mode instead uses a local whitewater approximation. A speed gate S is multiplied by an activity term A derived from depth-compatible neighbouring surface-velocity differences, and a thin-water factor H based on estimated optical thickness. The threshold s₀ is adjustable. The maximum blend is 60%, reduced to 14% in thick water. Uniformly fast flow therefore remains largely transparent. This is a shading heuristic, not a physical foam phase or a persistent foam-particle simulation.

```text
α = S(|v|) · A(Δv) · (0.14 + 0.46 H(d))
S = smoothstep(s₀, 1.5 s₀, |v|)
H = 1 − smoothstep(0.45, 2.4, d)
```

The renderer also supports natural water, velocity tint and velocity-map modes, studio and outdoor environments, adjustable surface radius and pause controls.

## 4. Summary

The project implements the complete path from particle-based SPH discretisation through GPU neighbourhood construction, force evaluation and time integration to interactive surface rendering. Compact-support kernels, GPU prefix sums, boundary-density compensation and free-slip contact address numerical and implementation issues; depth reconstruction and local velocity-dependent shading improve visual continuity and make the flow easier to inspect.

The current solver is weakly compressible, uses fixed time stepping and one-way solid interaction. Its screen-space thickness and whitewater are approximations. Further work could investigate adaptive time stepping, more accurate solid boundary integration, anisotropic surface reconstruction and persistent foam particles.

The gallery and video show the simulation in its surface and particle visualisation modes. The code section contains selected shaders from the current implementation.
