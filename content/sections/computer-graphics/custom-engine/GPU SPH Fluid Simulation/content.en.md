# GPU SPH Fluid Simulation & Screen-Space Water Rendering

This project combines GPU-based Smoothed Particle Hydrodynamics (SPH) with real-time water rendering in my in-development Phantom Engine. The simulation is implemented in C++17 and OpenGL 4.5, with compute shaders handling spatial partitioning, neighbour queries, density, pressure, forces and particle integration.

The current version focuses on the connection between numerical simulation, GPU performance and visual presentation. It supports both direct inspection of particle motion and reconstruction of a transparent water surface from the same simulation data.

## Simulation Configuration

| Parameter | Value |
|---|---:|
| Default particle count | 500,000 |
| Maximum particle count | 1,000,000 |
| Runtime adjustment | 50,000 particles per step |
| Spatial grid | 64 × 64 × 64 |
| Compute work-group size | 256 |
| Physics time step | 0.003 |
| SPH smoothing radius | 1.0 |
| Default surface rendering radius | 0.4 |

Particles are initialised with a spatially varying velocity field to generate bulk flow, waves and wall impacts rather than starting from a stationary pool. Particle count can be adjusted during execution without restarting the simulation.

## GPU SPH Pipeline

1. Assign particles to cells and count cell occupancy.
2. Compute cell offsets using a GPU prefix sum.
3. Reorder particle data by cell to construct contiguous neighbour ranges.
4. Evaluate density using the compact-support Poly6 kernel, including self-contribution and wall-density correction.
5. Compute pressure using a non-negative linear equation of state: `P = max(0, k * (rho - rho0))`.
6. Accumulate symmetric pressure forces, viscosity, gravity and solid contact forces from the local neighbourhood.
7. Integrate velocity and position with semi-implicit Euler and resolve container contacts.

The regular grid restricts neighbour searches to the surrounding 27 cells. GPU prefix sums eliminate the CPU readback previously used to construct cell offsets. The simulation uses a fixed physics time step and supports one or two substeps per rendered frame.

## Boundary Handling and Solid Interaction

The container uses free-slip collision response, preserving tangential velocity while correcting outward normal velocity. Analytic wall-density compensation estimates the missing kernel support near container faces; a corresponding pressure term pushes compressed fluid away from the boundary. Contributions at edges and corners are approximated.

A movable sphere interacts with the fluid through a normal penalty force and contact damping. Its tangential damping and external drag field are disabled to avoid artificial adhesion. The sphere is user-controlled, so this is one-way fluid–solid coupling rather than a fully coupled rigid-body simulation.

## Screen-Space Fluid Rendering

The rendering pipeline reconstructs a water surface directly from particle positions and velocities, without extracting a triangle mesh.

### 1. Scene Color and Depth

The background and solid objects are rendered into a color texture and a 32-bit floating-point depth texture, providing the occlusion and refraction inputs.

### 2. Particle Depth and Velocity

Camera-facing particle sprites use analytic ray–sphere intersection to reconstruct the visible surface. The surface buffer stores linear view-space depth together with the three components of particle velocity.

### 3. Thickness Accumulation

An additive pass accumulates ray chord lengths through particles, clipped by solid-scene depth. This gives an approximate optical thickness for water absorption and refraction.

### 4. Bilateral Filtering

Separable bilateral filtering smooths particle-scale depth and velocity variations while preserving important discontinuities. The renderer supports half-resolution reconstruction by default and a full-resolution quality mode.

### 5. Surface Shading

Surface normals are recovered from the filtered depth. Final composition combines environment reflection, screen-space refraction, Schlick Fresnel, Beer–Lambert absorption and specular highlights. Studio and outdoor cubemap environments are available.

## Velocity Visualisation and Local Foam

Particle velocity is mapped to a blue-to-red color ramp for inspecting fluid motion. The natural water mode instead uses a local whitewater approximation based on speed, neighbouring surface-velocity differences and estimated optical thickness. This suppresses whitening in uniformly moving or deep water. Foam is a shading approximation, not an independently simulated foam phase.

## Runtime Controls

| Key | Action |
|---|---|
| W/A/S/D, mouse | Camera movement |
| J/L, H/Y, I/K | Move the control sphere |
| Up / Down | Add / remove 50,000 particles |
| C | Water surface / velocity points / particle spheres |
| X | Natural water / velocity tint / velocity map |
| `[` / `]` | Adjust speed-color and foam threshold |
| - / = | Adjust surface rendering radius |
| Q | Switch reconstruction resolution |
| P | Pause simulation |
| T | Switch simulation stepping mode |
| V / B | Toggle environment / container outline |

## Core Implementation

The code section contains selected compute and fragment shaders from the current implementation, including GPU prefix sums, particle partitioning, SPH forces, boundary handling, particle depth and thickness, bilateral filtering and water composition.
