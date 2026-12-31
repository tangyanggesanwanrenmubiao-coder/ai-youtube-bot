# AI YouTube Discord Bot (Vercel)

## Vercel environment variables
- `DISCORD_PUBLIC_KEY`: Discord Developer Portal > General Information > PUBLIC KEY
- `DISCORD_CLIENT_ID`: Discord application ID
- `DISCORD_TOKEN`: Bot token (secret; never commit it)

## Deploy
Deploy this GitHub repository to Vercel. In Project Settings > Environment Variables, add the three variables above.

Set Discord Developer Portal > General Information > INTERACTIONS ENDPOINT URL to:
`https://YOUR-PROJECT.vercel.app/api/interactions`

Then run `npm run register` once in a trusted terminal with `DISCORD_CLIENT_ID` and `DISCORD_TOKEN` set, to register slash commands.

## Current limitations
Vercel uses request-based functions, not a permanently connected Discord Gateway bot. The interaction endpoint supports /idea, /script, /shorts, /video, /upload, and /status. In this version /shorts and /video return script guidance, not MP4 files. YouTube upload is not implemented yet and requires Google OAuth plus durable video storage. No secrets are stored in source control.
