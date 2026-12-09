import { copyFile, mkdir } from "node:fs/promises";

const directory = new URL("../public/vendor/", import.meta.url);
await mkdir(directory, { recursive: true });

const worker = "maplibre-gl-worker.mjs";
const source = import.meta.resolve(`maplibre-gl/dist/${worker}`);
await copyFile(new URL(source), new URL(worker, directory));
