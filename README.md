# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@1.10.0 create --template minimal --types ts --install npm .
```

## Adding features

Add features to your project with `sv add`:

```sh
npx sv add
```

For example, to add Tailwind CSS:

```sh
npx sv add tailwindcss
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

> To deploy your app, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.

## Deploying to Cloudflare Pages

The app is a client-side SPA (`ssr = false`) built with `adapter-static`, so it deploys to Cloudflare Pages as static files. No Workers adapter is needed.

Create a Pages project from this Git repository with these settings:

| Setting                 | Value           |
| ----------------------- | --------------- |
| Framework preset        | SvelteKit (or None) |
| Build command           | `npm run build` |
| Build output directory  | `build`         |
| Node version            | `22` (also pinned in `.nvmrc`) |

Add these environment variables under **Settings → Environment variables** for both Production and Preview. They are baked in at build time, so set them before building:

- `VITE_GOOGLE_CLIENT_ID`
- `VITE_VERIFY_URL`

`static/_redirects` sends unknown paths to `index.html` so client-side routes such as `/dashboard/templates/123` work on refresh.

Google sign-in also needs the Pages URL (for example `https://<project>.pages.dev` and any custom domain) added as an authorized JavaScript origin on the OAuth client.
