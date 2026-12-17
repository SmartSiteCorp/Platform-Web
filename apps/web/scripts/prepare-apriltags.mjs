import { writeFile, mkdir } from "node:fs/promises";

const source = "https://raw.githubusercontent.com/AprilRobotics/apriltag/master/tag36h11.c";
const response = await fetch(source);
if (!response.ok) throw new Error(`AprilTag source: ${response.status}`);
const text = await response.text();
const codes = [...text.matchAll(/0x([0-9a-f]+)UL/g)].map((match) => match[1]);
const coordinates = (axis) =>
  [...text.matchAll(new RegExp(`tf->bit_${axis}\\[\\d+\\] = (\\d+);`, "g"))].map((match) =>
    Number(match[1]),
  );
const x = coordinates("x");
const y = coordinates("y");
if (codes.length !== 587 || x.length !== 36 || y.length !== 36)
  throw new Error("Unexpected tag36h11 layout");
const directory = new URL("../src/lib/apriltag/", import.meta.url);
await mkdir(directory, { recursive: true });
const license = text.slice(2, text.indexOf("*/")).trim();
await writeFile(
  new URL("tag36h11.json", directory),
  JSON.stringify({ source, license, codes, x, y }) + "\n",
);
await writeFile(new URL("LICENSE.txt", directory), `${license}\n\nSource: ${source}\n`);
