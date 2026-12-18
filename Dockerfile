# Builds the simulator (Rust to WebAssembly) and the static site, and serves the site with an unprivileged nginx. The
# container stores no data and runs no simulation: circuits are simulated and kept in the user's own browser.

# The WebAssembly module and the site are the same for every platform, so they are built once on the build machine's
# platform. The Rust version is the one in rust-toolchain.toml and the CI workflow.
FROM --platform=$BUILDPLATFORM rust:1.100.1-slim AS wasm
WORKDIR /app
RUN rustup target add wasm32-unknown-unknown
COPY Cargo.toml Cargo.lock ./
COPY .cargo ./.cargo
COPY crates ./crates
RUN cargo build --release --locked --target wasm32-unknown-unknown --package quantum-lab-sim

FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
COPY --from=wasm /app/target/wasm32-unknown-unknown/release/quantum_lab_sim.wasm ./src/sim/generated/quantum_lab_sim.wasm
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.31-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
