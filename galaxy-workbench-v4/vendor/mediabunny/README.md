# Mediabunny 1.66.5

Mediabunny is licensed under the Mozilla Public License 2.0. The license is included in [LICENSE.txt](LICENSE.txt). The [corresponding source code](https://github.com/Vanilagy/mediabunny/tree/52ca0157194bad6ae3f2a4238cf7cffaa7b8449a) is available under the same license.

This module is a browser bundle of the [official npm package](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.5.tgz). It exposes the five exports used to read and decode MP4 and WebM. The application loads it only inside the video scan worker.

To reproduce the bundle in an empty directory, run `npm pack mediabunny@1.66.5` and `tar -xf mediabunny-1.66.5.tgz`. Save the following line as `mediabunny-entry.mjs` beside the extracted `package` directory.

```js
export { BlobSource, Input, MP4, VideoSampleSink, WEBM } from "./package/dist/modules/src/index.js";
```

```text
npx --yes --package=esbuild@0.28.2 esbuild mediabunny-entry.mjs --bundle --platform=browser --format=esm --target=es2022 --minify --legal-comments=inline "--banner:js=/*! Mediabunny 1.66.5 | MPL-2.0 | Source: https://github.com/Vanilagy/mediabunny/tree/52ca0157194bad6ae3f2a4238cf7cffaa7b8449a */" --outfile=mediabunny.min.mjs
```
