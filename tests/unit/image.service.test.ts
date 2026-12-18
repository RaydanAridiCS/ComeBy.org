import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processCoverImage } from "@/server/services/image.service";

async function png(): Promise<Buffer> {
  return sharp({ create: { width: 4, height: 3, channels: 3, background: "#1f4fd1" } })
    .png()
    .toBuffer();
}

const file = (bytes: Buffer | string, type: string) =>
  new File([typeof bytes === "string" ? bytes : new Uint8Array(bytes)], "cover", { type });

describe("processCoverImage", () => {
  it("re-encodes a real image as WebP under a random name", async () => {
    const { key, body } = await processCoverImage(file(await png(), "image/png"));
    expect(key).toMatch(/^covers\/[0-9a-f-]{36}\.webp$/);
    expect((await sharp(body).metadata()).format).toBe("webp");
  });

  it("refuses an SVG that claims to be a PNG", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"><rect/></svg>';
    await expect(processCoverImage(file(svg, "image/png"))).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("refuses bytes that are not an image at all", async () => {
    await expect(processCoverImage(file("hello", "image/jpeg"))).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("refuses a type the browser says is not an image", async () => {
    await expect(processCoverImage(file(await png(), "image/svg+xml"))).rejects.toMatchObject({
      code: "validation",
    });
  });
});
