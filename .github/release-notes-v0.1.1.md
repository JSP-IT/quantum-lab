Quantum Lab 0.1.1 updates the Docker image's web server; no visible changes. The static site is the same as in 0.1.0. Updating is optional and can wait for the next release.

## Changed

- Docker image based on nginxinc/nginx-unprivileged 1.31-alpine (from 1.29-alpine).

## Upgrading

No settings or data changes; circuits stay in the browser. Replace the image or the static files and reload the page.

Use `ghcr.io/jsp-it/quantum-lab:0.1.1` (or `:0.1`). Check the downloads with `sha256sum -c SHA256SUMS --ignore-missing`.
