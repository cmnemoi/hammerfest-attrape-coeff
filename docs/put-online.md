# Put the tool online

This guide shows how to host the tool on your own server.

## With Docker

Build the image and start it:

```console
docker build --tag attrape-coeff .
docker run --publish 8000:8000 attrape-coeff
```

Put a proxy with HTTPS in front of the port 8000. The server must reach `eternalfest.net`, where it reads the profiles of the players.

Without Docker, `npm start` runs the same server with Node 22. `HOST` and `PORT` choose where it listens.

## With files only

Any host of static files can serve the folder `site/`. The link of a profile does not work there: each player pastes their profile page instead.

## With the CI

Each commit on `main` that passes the checks pushes the image to `ghcr.io/cmnemoi/hammerfest-attrape-coeff`. To deploy it on a server over SSH:

1. On the server, install Docker or Podman, and write `~/compose.vps.yaml`. It publishes the port of the tool:

   ```yaml
   services:
     website:
       ports:
         - "127.0.0.1:8210:8000"
   ```

2. In the settings of the repository, add the variables `VPS_HOST`, `VPS_PORT` and `VPS_USER`, and the secret `VPS_SSH_KEY`.
3. Run the workflow `CI/CD` on `main`. It copies `compose.prod.yaml` to `~/www`, starts the new image, then checks that <https://attrape-coeff.cmnemoi.com> answers.

Without `VPS_HOST`, the workflow skips the deployment. Each Monday, it builds the image again on an updated Node.
