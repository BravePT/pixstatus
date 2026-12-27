# Security

## Keep it on a trusted network

PixStatus has no login. Anyone who can open the page can read the names, states and addresses of your services. Do not expose it to the internet. If you need it away from home, use a VPN or a reverse proxy that asks for a login.

## What it can and cannot do

- It only reads. The collector sends `GET` requests to the addresses in your homelab file and opens a TCP connection for the internet check.
- It has no access to the Docker socket and needs no passwords, tokens or API keys. Do not put credentials inside the addresses: the page receives them.
- It accepts self-signed certificates when it tests a service, because homelabs use them. It only looks at the status code of the answer.
- The container runs as a normal user, with a read-only file system and no added capabilities.
- Whoever can edit the homelab file decides which addresses the server contacts. Treat that file as trusted.

## Report a problem

Please do not open a public issue for a vulnerability. Use **Report a vulnerability** in the Security tab of this repository. Only the latest version receives fixes.
