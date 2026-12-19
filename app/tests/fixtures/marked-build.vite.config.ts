// A test build of the app (tests/app-update.check.mjs). It adds a build mark to the page,
// so the check tells build A from build B. The app source stays unchanged.
import { mergeConfig } from "vite";
import base from "../../vite.config.ts";

const mark = process.env.APP_BUILD_MARK ?? "A";

export default mergeConfig(base, {
  plugins: [
    {
      name: "build-mark",
      transformIndexHtml: () => [
        { tag: "script", children: `document.documentElement.dataset.build = ${JSON.stringify(mark)};`, injectTo: "head-prepend" },
      ],
    },
  ],
});
