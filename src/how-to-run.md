# How to Run the JSON Ancestor Analyzer on Your Computer

This guide assumes you've never set up a coding project before. Just follow the steps in order.

---

## What You'll Need

- A computer running Windows, Mac, or Linux
- An internet connection for the initial setup
- About 10 minutes

---

## Step 1 — Install Node.js

Node.js is a free program that lets your computer run JavaScript apps like this one.

1. Go to **https://nodejs.org**
2. Click the big green button that says **"LTS"** (that's the stable version)
3. Download and run the installer — the default options are fine

To check it worked, open a Terminal (Mac/Linux) or Command Prompt (Windows) and type:

```
node --version
```

You should see something like `v20.11.0`. If you do, you're good.

---

## Step 2 — Create a New Project

In your Terminal or Command Prompt, run these commands one at a time:

```
npm create vite@latest json-analyzer -- --template react
cd json-analyzer
npm install
```

This creates a folder called `json-analyzer` and installs everything the app needs.

---

## Step 3 — Drop In the App File

1. Download the `App.jsx` file from this chat
2. Open the `json-analyzer` folder on your computer and go into the `src` folder inside it
3. **Replace** the existing `App.jsx` in that folder with the one you just downloaded

That's it — no renaming needed.

---

## Step 4 — Start the App

Back in your Terminal, run:

```
npm run dev
```

Then open your browser and go to **http://localhost:5173** — your app is running!

---

## Using the App

1. You'll see an upload screen — click it or drag a `.json` file onto it
2. Your JSON appears on the left, the analysis on the right
3. **White text** = value appears somewhere in its ancestor chain
4. **Red text** = exception — the value doesn't appear anywhere above it in the JSON tree
5. Press **⌘+Enter** (Mac) or **Ctrl+Enter** (Windows) to re-analyze after edits

---

## Stopping the App

Press **Ctrl + C** in the Terminal. To start it again later, just run `npm run dev` again.

---

## Troubleshooting

**"npm is not recognized"** → Node.js didn't install correctly. Try reinstalling from nodejs.org.

**The page is blank** → Make sure `App.jsx` is inside the `src` folder, not the main project folder.

**Port already in use** → Vite will try the next available port automatically — check the Terminal for the correct URL.
