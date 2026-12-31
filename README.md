# Jilowa AI
## Termux
    pkg install nodejs-lts git unzip
    cp .env.example .env    # fill it in
    npm install
    npm run server          # terminal 1
    npm run dev             # terminal 2
Production: `npm run build && npm start`

Vercel: `npx vercel`, add the .env values in project settings, then `npx vercel --prod`.
Netlify: `npx netlify-cli deploy --build --prod` after adding the same variables.
GitHub Actions secrets: VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID.

## Setup
- Firebase: enable Google and Email/Password, and add your domain to Authorized domains.
- MongoDB Atlas: allow your host's IPs under Network Access.
- Web Search, Scan Website and Run Python are prompts; your engine must perform them.
