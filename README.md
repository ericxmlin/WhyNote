# WhyNote

Your personalized AI-driven mistake book.

## [Launch WhyBook →](https://ericxmlin.github.io/WhyNote/)

Open WhyBook directly in your browser. No installation required. Start for free in Guest Mode.

**Every mistake has a why.**

WhyBook helps students find the first mistake supported by their work, understand its cause, and practice solving the problem independently.

[Deployment and rollback](docs/Deployment.md) · [Personal AI setup](docs/PersonalAI.md) · [V1.1 setup and test notes in Chinese](docs/V1.1-zh.md)

## Use WhyBook Online

Open the link above on your phone, tablet, or computer. Select **Import Photo**, use the camera button, or select **Enter Manually**. Save your first problem with **Save Without Analysis**. Find it in **Notebook** to add a note, mark it as a favorite, or try it again.

On a computer, drop an image onto the home screen or paste a screenshot from the clipboard. Press **/** to search the notebook. In the editor, use **Ctrl+S** or **Cmd+S** to save. A wide screen shows your submission beside the feedback. On smaller screens, scroll through the same sections vertically.

To explore a diagnosis, open **Minimum of a Quadratic** under **Recently Added**, select the first incorrect line, and expand **How to Fix It**. Try your own solution with **Try Again**. Sample analyses are prewritten. The app keeps the original language of imported questions and answers.

On supported devices, choose **Install app** or **Add to Home Screen** in the browser menu. Let the first online visit finish before going offline.

### Guest Mode

The public site includes the full local notebook, 64 preset courses, custom courses, nine labeled samples, and weekly progress. No sign-in or API key is required. Guest records stay on this device in this browser profile. Clearing site data can erase them. Where available, **Profile → Previous demo progress** shows saved items and successful retries from the earlier three-question demo separately.

### Connect Your Own AI

The public site serves static files. It has no personal gateway, managed model, or cloud account service attached. You can use the notebook without these services. Check **Profile → AI Settings** for the connection status.

For live analysis, follow the [personal gateway guide](docs/PersonalAI.md) on your own computer or private server. Create a short-lived access key locally. In your private build, open **AI Settings**, select the provider, enter the temporary `wb_` key, and choose **Test Connection**. Select a model returned for your account, then **Connect AI**. The test checks model access. It does not purchase credit or verify the quality of a response.

- Use your own API allowance in Guest Mode or Account Mode. Your AI provider may charge you for API usage. WhyBook does not include API credits. ChatGPT Plus and API usage are billed separately.
- The gateway supports OpenAI. The Gemini adapter is disabled by default and restricted to eligible, access-controlled professional use by adults. The public student site cannot enable it. See the [provider terms and restrictions](docs/PersonalAI.md#choose-a-connection).
- Choose **Quick Explanation**, **Step-by-Step**, or **Socratic Tutor** in **Profile → AI preferences**. Adjust the grade level, technical vocabulary, alternative solutions, prevention tips, and answer visibility.
- For **Read Photos**, inspect each processed image and approve the upload. Check the transcription, any uncertain symbols, and the selected course. Choose **Confirm text** before analysis. **Analyze My Mistake** and **Get Solution** default to text only. A model restricted to text works with manually entered questions.
- If a request fails, retry or choose **Save Without Analysis**. If an existing edit was interrupted, reopen that question, select **Edit**, then **Resume edit**. The app stores unsaved edits separately from the draft of a new question.

## Local Development

This repository contains the full source for **WhyBook V1.1**, including the web app, mobile build configurations, AI server, database migrations, tests, and design assets.

Install [Node.js 24 LTS](https://nodejs.org/) and Git, then run the following commands in a terminal.

```sh
git clone https://github.com/ericxmlin/WhyNote.git
cd WhyNote
npm ci
npm run dev
```

Open the local URL shown in the terminal. The app starts in guest mode with sample analyses and requires no API keys.

- To **run the web build**, use `npm run build`, then `npm start`.
- To **try the single-file demo**, run `npm run offline`, then open `artifacts/WhyBook-Offline.html`.
- To **create a release package**, build both versions in a clean demo environment. Then use Python 3 to run `python3 scripts/package_release.py`. The script collects source files tracked by Git and writes the package and download page to `dist/downloads/`. Check the configuration and file list before publishing.
- To **test the core logic**, run `npm test`. See the [testing guide](docs/Testing.md) for additional checks.

Keep cloud sync and live AI settings in local configuration files. Never commit real credentials, student information, or personal submissions.

Run `npm run build:pages` and `npm run test:pages` to build and check the GitHub Pages version under `/WhyNote/`. The output goes to `dist-pages/`. The standalone domain and Capacitor builds still use `dist/`.

## Using WhyBook

WhyBook keeps the problem and your original work together. It uses the steps you show to identify the first mistake it can verify. You can then review what went wrong and try the problem again on your own. The interface, examples, and AI feedback default to US English. Imported questions and student answers keep their original wording.

### Try the offline version

1. Build the offline version locally or use the copy in the release package. **Open the demo** by loading `artifacts/WhyBook-Offline.html` in a recent desktop version of Chrome or Edge. If your browser restricts storage or camera access for local files, use the local server described below. You can try the demo without an account or API keys.
2. Under **Recently Added**, open the first example, **Minimum of a Quadratic**. Select the third line to see why the vertex falls outside the given interval. Expand **How to Fix It** to see how to evaluate the endpoints. Select **Try Again** and enter a new solution. Once you have checked it, select **Mark as corrected**, then **Save attempt**. Your first solution remains under **Original submission**.
3. To **add a question**, select **Import Photo** on the blue home screen card to choose an existing image. To take a photo, use the center camera button in the bottom bar on a phone or **Scan** at the top on wider screens. You can also select **Enter Manually** to type. Add one question at a time with up to five photos. Label each photo as the question, your work, your answer, or the reference answer.
4. To **check the images**, adjust the four crop corners, rotate the page, or use **Smart Enhance**. Add missing text if needed, then select **Save Without Analysis**. Without AI credentials, you can save just the images. WhyBook will leave the analysis blank. Wrap typed math in dollar signs, as in `$x^2-4x+3$`.
5. In **Notebook**, you can search, filter, and switch between list and card views. You can also add several questions to favorites or delete them in one go. Choose **Filters → Origin → My own** to see only your questions. **Profile → Remove sample questions** removes the examples and their notes while keeping your own questions.
6. Use **Profile → Learning setup** to change courses and grade level. In a fresh browser profile, append `#setup` to the web address to open the welcome screen. Live mode and native apps show onboarding on first launch. **AI preferences** offers three explanation styles, an option to hide answers, and enhanced contrast.
7. **Weekly Progress** resets on Monday at midnight in your device's time zone. It counts only your own questions added this week in the current curriculum. The percentage is the share of those questions you have manually marked **Corrected**. Reading an explanation, working on a sample, or saving a retry alone does not raise the percentage.

### Run the built web app locally

Install [Node.js 24 LTS](https://nodejs.org/). Open a terminal in the project root containing `package.json` and the built `dist` directory. The release package already includes both.

```sh
npm start
```

Keep the terminal open and visit [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Press Ctrl+C to stop the server. Only the computer running the server can reach it. See the [mobile build and device testing guide](docs/Mobile.md) to test on a phone over your local network, build an APK, or generate an iOS project.

**Where your data lives**

The online demo, offline HTML file, local server, and native apps each use separate local storage. Guest records stay where you created them. To find them again, use the same address, browser profile, and device. Private browsing, clearing site data, resetting the app, or uninstalling it can erase records. The source package contains no user questions or accounts.

## Development workflow

With Node.js installed, run these commands from the project directory. The first installation requires internet access.

```sh
node --version
npm --version
npm ci
npm run dev
```

Open the **Local** URL printed in the terminal. The page refreshes as you edit the source. After stopping the development server, run `npm run build` to regenerate `dist` and `npm run offline` to update the offline HTML file. Rebuild after changing frontend configuration. The single-file version always runs in local guest mode, even when the development environment connects to live services.

### Project structure

| Area | Implementation |
| --- | --- |
| App and navigation | `src/main.tsx` manages tabs, question entry, camera access, and dialogs. The web demo opens on the home screen so visitors can try it without signing up. |
| Interface | `src/screens/` and `src/components/` use React, TypeScript, Lucide, KaTeX, and Inter. They support dark mode, device safe areas, and reduced motion. |
| Local storage | `src/library.ts` uses Zustand and IndexedDB to keep profiles, drafts, questions, and deletion markers separate for each account. Each retry adds a new attempt. |
| Courses | `src/curricula/` defines 64 preset courses, grade levels, and curriculum versions. Students can create custom courses. Four AP courses include subject-specific guidance. |
| Localization | `src/locales/en.json` and its companion `en-US.json` contain navigation labels and i18next translations keyed by English source text. Wrap new strings in `t()` and run `npm run locales` to update the catalog. Sample questions live in the curriculum directory. |
| Image processing | `src/services/image.ts` detects page edges, corrects perspective and skew, reduces noise, and enhances images on the device. It corrects orientation, resizes, and compresses the original. It saves that uncropped image alongside the processed copy. It does not generate missing details or erase handwriting. |
| AI analysis | `src/services/ai.ts` calls only the app's protected API. The `server/` directory contains prompts, provider adapters, Zod validation, and rules for deciding whether a student's work supports a diagnosis. |
| Cloud sync | `src/services/cloud.ts` and `supabase/migrations/001_whybook.sql` handle user records, questions, media references, usage logs, row-level security, and private object storage. |
| Branding and mobile assets | `public/` contains the blue and mint folded-page W logo, illustrations, an avatar, and icons at 180, 192, 512, and 1024 pixels. After editing `public/logo.svg`, run `npm run icons` to regenerate the favicon, home screen icons, and maskable PWA icon with safe margins. |

## Mobile Development

See the [mobile development guide](docs/Mobile.md) for platform prerequisites and device tests. React and Capacitor 7 let the web app, single-file demo, and mobile apps share cropping, math rendering, and data handling. The browser version runs without Expo Go. Mobile apps can use the system camera and photo picker. Capacitor generates iOS and Android projects on demand. This version uses a WebView and IndexedDB and has no dependency on Expo Router or native SQLite.

## Optional services

**Guest mode in the full app**

No setup is required. Each of the nine English sample questions includes its own worked response and an explanation labeled **Sample AI Analysis**. The calculus example includes a correct solution. For new uploads, you can organize photos manually in guest mode.

**Accounts and sync**

Follow the [Supabase setup guide](docs/Supabase.md). For a new, isolated test project, run [migration 001](supabase/migrations/001_whybook.sql) followed by [migration 002](supabase/migrations/002_sync_revision.sql). For a test project already on the 1.0 schema, apply only 002. Configure email verification, the exact redirect URL, and the public frontend variables in `.env.local`. The sign-in view supports registration, resending verification email, and password recovery. After signing in you can choose whether to copy your guest questions. The guest copy stays on this device.

The database uses a composite primary key made up of the user UUID and question UUID. Each question stores a course snapshot, steps, notes, and retries in JSONB. Images are linked to a private storage bucket. Sync verifies ownership, merges retries by ID, and retries after the network returns. After the first successful sync, changes to separate field groups can merge automatically. If both devices change the same group, use **Profile → Review conflicting edits** to choose a version. Older records use timestamps until the first sync establishes a baseline. Deletions take precedence. The second migration rejects stale writes to existing records.

**Managed AI analysis**

1. Follow the [AI service guide](docs/AI.md) to configure `server/.env`. In a separate terminal, run `npm run api`. Point the frontend at that API and restart the frontend.
2. Sign in and select **Read Photos**. Check the question, any symbols the system could not read confidently, and each line of your work.
3. Choose **Analyze My Mistake** or **Get Solution**. If the submitted work provides too little evidence to identify an error, the app offers general guidance.

Keep AI provider keys and administrator credentials out of `VITE_` variables, web pages, and app packages.

Related guides in Chinese · [Curriculum and academic scope](docs/Curricula.md) · [Android and iOS](docs/Mobile.md) · [Test procedures and acceptance checklist](docs/Testing.md)

## Current status and limitations

- The web and offline guest flows support image processing, English onboarding, interactive examples, notebook management, and retries. Development and testing used Node.js 24 and Chromium. See the acceptance checklist for details.
- The service integrations, database migrations, and access policies are implemented. Automated tests use synthetic credentials, mock providers, simulated account sessions and an isolated PostgreSQL database. Paid models, hosted Supabase, real email delivery, and sync across physical devices remain unverified. Recognition accuracy on real submissions is unknown. Claude, DeepSeek, and custom provider endpoints are not available through the personal gateway.
- Automatic page detection works best when the page is clear and contrasts with its background. For complex images, adjust the four corners manually. You can open a step to read feedback, but the app cannot yet reliably locate the corresponding handwriting in the original photo. Storing many high-resolution images over time may exhaust the browser's storage quota.
- AP content draws on general academic topics and public course pages. It has not been checked item by item against the official Course and Exam Description for a specific year. WhyBook is independent of the College Board. AI solutions can be wrong. Double-check symbols, units, assumptions, and the evidence behind each explanation.
- Both native test projects have been generated and synced. Neither has been compiled, signed, installed on a physical device, or submitted to an app store. The native apps are not ready for public release.

## Privacy & Security

Cover names, school details, student IDs, and exam numbers **before taking a photo**. Cropping leaves the original image intact. When you use an account, WhyBook syncs both the original and the processed image. The original photo is never an automatic fallback for AI. If a processed image is missing, reprocess it or use text only. AI receives only the current task after confirmation. Personal notes and unrelated questions stay out of the request.

**Profile → Privacy & Data** explains storage, cloud sync, sharing, and deletion. Use a gateway you control. Never paste your provider API key into the website. The temporary bearer token stays in tab memory and clears when you refresh, disconnect, or switch accounts. It does not sync to Supabase. Protect it like a password until it expires. The gateway uses the provider credential only for the current request. The provider's own retention rules apply.

Minors should check with a parent or guardian before using the app. Before a public release, review privacy, regional legal requirements, security, and accessibility.

## Roadmap

| Planned version | Scope |
| --- | --- |
| **V1.2 · Learning Intelligence** | AI mistake reports, weakness detection, recurring mistake patterns, AI rechecks, similar question generation, smart review, and personalized learning recommendations |
| **V1.3 · Productivity** | PDF export, printable worksheets, batch exam import, automatic question splitting, handwriting region highlighting, and review reminders |
| **V1.4 · Expansion** | Chinese interface, IB, A-Level and IGCSE curricula, Studyfolio integration, and iOS and Android store releases |

### Validation priorities

1. Evaluate live models on authorized, anonymized test papers. Include ambiguous handwriting, valid alternative solutions, and cases with too little evidence. Collect reliable coordinates for each solution step.
2. Verify email delivery, data isolation between two accounts, and recovery from conflicting offline edits across devices. Test camera behavior and storage limits on iOS and Android.
3. Complete the annual curriculum review and the privacy compliance review. Then assess demand for more languages, review schedules, and notebook exports.

See [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) for third-party licenses.
