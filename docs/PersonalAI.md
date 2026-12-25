# Personal AI in WhyBook 1.1

**The personal gateway requires a separate installation.** GitHub Pages serves static files and cannot run this server. The public notebook works without credentials. A connection test checks access to a model list. It cannot establish that generation will succeed, that an account has credit, or that a model reads handwriting accurately. The automated provider tests use simulated credentials and responses.

## Choose a connection

| Setup | Required | Who pays for model requests |
| --- | --- | --- |
| Guest notebook and sample analyses | A browser | No external model calls |
| Personal AI in Guest or Account Mode | Your own private build, gateway and provider account | Your provider account |
| [Managed AI](AI.md) | Configured server and Supabase sign-in | The service operator |

Your AI provider may charge you for API usage. WhyBook does not include API credits. A ChatGPT Plus subscription and OpenAI API billing are separate. Set a spending limit where available and check your provider's billing dashboard.

Run the personal gateway **only on infrastructure you control**. Use your own private browser build. Do not send provider keys to public sites, other people's servers, support chats or other users. The [OpenAI Services Agreement](https://openai.com/policies/services-agreement/) restricts transferring API keys to third parties. Follow the [API authentication guidance](https://developers.openai.com/api/reference/overview/). The web app accepts only a temporary gateway token starting with `wb_`.

**Google Gemini is disabled by default.** [Gemini API terms](https://ai.google.dev/gemini-api/terms) restrict use to professional or business purposes and users 18 or older. They also prohibit clients directed toward or likely to be accessed by minors. Do not enable Gemini on the public student site, in a general school deployment or for consumer use. An adult professional may evaluate the adapter only in an isolated, access-controlled, eligible environment with no access by minors. Check regional and paid-service requirements. Never submit personal, sensitive or confidential information to unpaid services.

## Start locally on one computer

1. Install [Node.js 24 LTS](https://nodejs.org/) and Git. In a terminal, clone the repository, install the locked dependencies and initialize the gateway. If you already have a checkout, use its project directory.

   ```sh
   git clone https://github.com/ericxmlin/WhyNote.git
   cd WhyNote
   npm ci
   npx tsx server/issue.ts init
   ```

   Initialization creates the ignored file `server/.env.personal` once. Keep the random sealing secret private. A second initialization refuses to overwrite your file. It contains no provider key.

2. Add the following line to `.env.local` in the project root. This public configuration contains just a server address. Never put any credential in a variable starting with `VITE_`.

   ```dotenv
   VITE_PERSONAL_API_URL=http://127.0.0.1:8788
   ```

3. In the first terminal, start the gateway and leave it running.

   ```sh
   npx tsx server/personal.ts
   ```

4. In a second terminal at the project root, run `npm run dev`. Open the displayed local address. The default allowed origins are `http://localhost:5173` and `http://127.0.0.1:5173`. If Vite chooses a different port, add that exact origin to `PERSONAL_ORIGINS` and restart the gateway.

5. Create a restricted project key in the [OpenAI API dashboard](https://platform.openai.com/api-keys). Give it only the model listing and generation access needed. In a third private terminal on the same computer, run the command below. Type the provider key only at the hidden prompt. Do not add the key to the command line, a script or a log.

   ```sh
   npx tsx server/issue.ts openai
   ```

6. In **Profile → AI Settings**, choose **OpenAI**. Enter only the temporary `wb_` token from your terminal. Select **Test Connection**, choose a returned model, then select **Connect AI**. Clear your clipboard and terminal scrollback. Use **Disconnect** to clear the connection. Refreshing the page also clears it.

7. Try a typed practice problem first. For photos, cover personal details **before taking the picture**. Check every processed image before sending it. Use **Read Photos** and correct uncertain symbols before requesting feedback. Choose **Save Without Analysis** if you want to keep the work without sending anything else. In Account Mode, cloud sync is separate and may upload the uncropped original too.

For an eligible private professional Gemini deployment, first restrict access outside the app. Set `PERSONAL_PRIVATE_ADULT_PROFESSIONAL_GEMINI=true` in `server/.env.personal`, restart the gateway, and use `npx tsx server/issue.ts gemini` with your own [Gemini API key](https://ai.google.dev/gemini-api/docs/api-key). Select **Google Gemini** in the private build. The gateway rejects this option on GitHub Pages origins. A configuration flag alone cannot verify age or eligibility.

## Deploy on your own private host

- Keep the gateway and the command that issues tokens on the same trusted machine. Use a secret manager to inject settings in production. Keep the random 32-byte `PERSONAL_SEAL_KEY` encoded as 64 hexadecimal characters. Never serve this directory over HTTP.
- Set `PERSONAL_ORIGINS` to a comma-separated list of exact trusted frontend origins, such as `https://study.example.org`. Omit paths and trailing slashes. Use a dedicated origin under your exclusive control. Browser origins include all paths on a host.
- Keep the gateway on loopback, default port `8788`. Set `PERSONAL_PORT` to change it. Place a trusted HTTPS reverse proxy on the same machine. Forward only `/api/personal/` to the loopback port. Overwrite incoming forwarding headers with the verified protocol and client IP. Set `PERSONAL_TRUSTED_PROXY_IPS=127.0.0.1` only for that proxy. Restrict network access to the owner. Disable request, body, header and response logging, debug dumps and third-party tracing.
- Put the HTTPS origin of that proxy in `VITE_PERSONAL_API_URL` before running `npm run build`. Publish only `dist/` on the private frontend host. Do not publish source, configuration or secrets. Plain HTTP is limited to loopback development. The standalone offline file does not connect.
- Set `PERSONAL_TEXT_ONLY=true` to disable photo requests. The frontend can still send typed work. Restart the gateway after changing settings and retest the connection.
- Use a single gateway process. Rate and concurrency limits are in memory. Before scaling, add a shared limit mechanism that stores only nonsecret identifiers.

## Security and data flow

The local CLI seals the provider credential, provider identity and expiration time with AES-256-GCM and a random nonce. The resulting **bearer token** authorizes spending for 60 minutes. Anyone who obtains it can make requests until it expires. Disconnect clears the current page and cancels requests, but it does not revoke an externally copied token. If a token leaks, stop the gateway, replace the sealing secret and restart. If a provider key might have leaked, revoke it with the provider immediately.

The gateway opens the token only to handle the current request. It does not create a key database, store submissions, log prompts, or use developer credits as a fallback. The browser sends the bearer token in the authorization header. The provider receives its own key, instructions, and the submitted problem or confirmed images. No provider key goes to Supabase. The managed API uses separate authentication and credentials.

Provider retention rules still apply. OpenAI's `store: false` does not establish zero data retention. Read [data controls](https://developers.openai.com/api/docs/guides/your-data) and [guidance for users under 18](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance). Obtain required guardian consent. Do not send personal data of children below 13 or the applicable digital consent age without the required safeguards, including approved zero data retention. Use fictional examples for testing.

## Provider capabilities and verification

The server checks the provider's model list on every test and request, then filters it against a reviewed list. The models below have documented text, image, reasoning and structured response support. This does not guarantee math accuracy, project access or future availability. Explicit provider and deployment restrictions take precedence.

| Provider | Reviewed model documentation | Request format |
| --- | --- | --- |
| OpenAI | [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini), [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra) | [List models](https://developers.openai.com/api/reference/resources/models/methods/list), [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create), [strict JSON Schema](https://developers.openai.com/api/docs/guides/structured-outputs) |
| Google Gemini | [3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), [3.6 Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.6-flash) | [Models](https://ai.google.dev/api/models), [generateContent](https://ai.google.dev/api/generate-content), [structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) |

Only the configured adapters can send requests. URLs, headers and model identifiers cannot be supplied as proxy destinations. The server blocks redirects and duplicate concurrent requests per session. Per-minute limits are 60 requests per IP and 12 per session. Tests accept up to 1 KiB of JSON, learning requests up to 16 MiB including base64, and each decoded image up to 8 MiB. The provider deadline is 60 seconds.

For an invalid or expired token, create a new one using the correct provider. For no available models, check project permissions. For quota errors, check provider billing. For rate limits, wait before retrying. For timeouts or oversized uploads, try smaller images. For a blocked origin, check the exact port, protocol and proxy settings. Never post tokens or unredacted logs with a support request.

Run `npm test` to exercise the local contracts with simulated upstream services. The tests do not send credentials or student work to providers. Anthropic, DeepSeek and arbitrary OpenAI-compatible endpoints are outside this personal gateway.
