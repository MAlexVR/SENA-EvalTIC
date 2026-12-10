import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import fs from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";

const db = vi.hoisted(() => ({
  instructor: { findUnique: vi.fn() },
  appConfig: { findUnique: vi.fn() },
  imagenSubida: { create: vi.fn(), aggregate: vi.fn(), delete: vi.fn() },
}));
const cloudinary = vi.hoisted(() => ({ config: vi.fn(), uploader: { upload_stream: vi.fn() } }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("cloudinary", () => ({ v2: cloudinary }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));

import { destinoImagenes } from "@/lib/almacenamiento";
import { aWebp } from "@/lib/imagenes";

const lienzo = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#39a900" } });

let dir: string;
beforeEach(() => {
  vi.resetAllMocks();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "uploads-"));
  vi.stubEnv("UPLOAD_DIR", dir);
  db.instructor.findUnique.mockResolvedValue({});
  db.appConfig.findUnique.mockResolvedValue(null);
  db.imagenSubida.create.mockResolvedValue({ id: "i1" });
  db.imagenSubida.aggregate.mockResolvedValue({ _sum: { bytes: 1000 } });
});
afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

const subir = async (contenido: Buffer, type = "image/png") => {
  const { POST } = await import("@/app/api/instructor/upload-image/route");
  const form = new FormData();
  form.append("file", new File([new Uint8Array(contenido)], "../../x.png", { type }));
  return POST(new NextRequest("http://test/x", { method: "POST", body: form }));
};

describe("where uploads go", () => {
  it.each([
    [null, true, true, "cloudinary"],
    ["local", true, true, "local"],
    ["cloudinary", true, true, "cloudinary"],
    [null, false, true, "local"],
    ["cloudinary", false, true, "local"],
    ["local", true, false, "cloudinary"],
    [null, false, false, null],
  ])("preference %s, cloudinary %s, local %s -> %s", (pref, cld, local, destino) => {
    expect(destinoImagenes(pref, cld, local)).toBe(destino);
  });
});

describe("conversion to WebP", () => {
  it("shrinks the longest side to 1920 without upscaling", async () => {
    const grande = await sharp(await aWebp(await lienzo(4000, 1000).png().toBuffer())).metadata();
    expect([grande.format, grande.width, grande.height]).toEqual(["webp", 1920, 480]);
    const chica = await sharp(await aWebp(await lienzo(300, 200).jpeg().toBuffer())).metadata();
    expect([chica.width, chica.height]).toEqual([300, 200]);
  });

  it("applies the EXIF orientation and drops the metadata", async () => {
    const girada = await lienzo(400, 100).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const meta = await sharp(await aWebp(girada)).metadata();
    expect([meta.width, meta.height]).toEqual([100, 400]);
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  it("keeps the frames of an animated GIF", async () => {
    const cuadros = Buffer.alloc(4 * 8 * 3, 0);
    cuadros.fill(255, 4 * 4 * 3);
    const gif = await sharp(cuadros, { raw: { width: 4, height: 8, channels: 3, pageHeight: 4 } })
      .gif({ loop: 0 })
      .toBuffer();
    const meta = await sharp(await aWebp(gif), { animated: true }).metadata();
    expect([meta.format, meta.pages]).toEqual(["webp", 2]);
  });

  it("rejects what is not really an image", async () => {
    await expect(aWebp(Buffer.from("<svg onload=alert(1)>"))).rejects.toThrow("JPEG, PNG, WebP o GIF");
    await expect(aWebp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'))).rejects.toThrow("JPEG");
  });
});

describe("local upload", () => {
  it("stores a random name inside UPLOAD_DIR and records its size", async () => {
    const res = await subir(await lienzo(10, 10).png().toBuffer());
    const { url } = await res.json();
    expect(url).toMatch(/^\/api\/imagenes\/[0-9a-f-]{36}\.webp$/);
    const nombre = url.split("/").pop();
    expect(fs.readdirSync(dir)).toEqual([nombre]);
    expect(db.imagenSubida.create.mock.calls[0][0].data).toMatchObject({
      instructorId: "inst-1",
      nombre,
      bytes: fs.statSync(path.join(dir, nombre)).size,
    });
  });

  it.each([
    ["the default of 50 MB", {}, null, 50],
    ["the global setting", {}, { valor: "10" }, 10],
    ["the instructor's own", { cuotaImagenesMB: 2 }, { valor: "10" }, 2],
  ])("enforces %s", async (_, instructor, global, mb) => {
    db.instructor.findUnique.mockResolvedValue(instructor);
    db.appConfig.findUnique.mockResolvedValue(global);
    const png = await lienzo(10, 10).png().toBuffer();
    db.imagenSubida.aggregate.mockResolvedValue({ _sum: { bytes: mb * 1024 * 1024 } });
    expect((await subir(png)).status).toBe(200);
    db.imagenSubida.aggregate.mockResolvedValue({ _sum: { bytes: mb * 1024 * 1024 + 1 } });
    const res = await subir(png);
    expect(res.status).toBe(413);
    expect((await res.json()).error).toContain(`${mb} MB`);
    expect(db.imagenSubida.delete).toHaveBeenCalledWith({ where: { id: "i1" } });
    expect(fs.readdirSync(dir)).toHaveLength(1);
  });

  it("rejects a file whose content is not an image", async () => {
    expect((await subir(Buffer.from("MZ..."), "image/png")).status).toBe(400);
    expect(fs.readdirSync(dir)).toEqual([]);
    expect(db.imagenSubida.create).not.toHaveBeenCalled();
  });

  it("keeps using Cloudinary when the instructor has it", async () => {
    db.instructor.findUnique.mockResolvedValue({
      cloudinaryCloudName: "c",
      cloudinaryApiKey: "k",
      cloudinaryApiSecret: "s",
    });
    cloudinary.uploader.upload_stream.mockImplementation((_o, listo) => ({
      end: () => listo(null, { secure_url: "https://res.cloudinary.com/c/x.png" }),
    }));
    const res = await subir(await lienzo(10, 10).png().toBuffer());
    expect(await res.json()).toEqual({ url: "https://res.cloudinary.com/c/x.png" });
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it("behaves as before without UPLOAD_DIR", async () => {
    vi.stubEnv("UPLOAD_DIR", "");
    const res = await subir(await lienzo(10, 10).png().toBuffer());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Cloudinary no configurado");
  });
});

describe("serving local images", () => {
  const pedir = async (nombre: string) => {
    const { GET } = await import("@/app/api/imagenes/[nombre]/route");
    return GET(new NextRequest("http://test/x"), { params: Promise.resolve({ nombre }) });
  };
  const nombre = "0f8fad5b-d9cb-469f-a165-70867728950e.webp";

  it("sends the file with a fixed type and nosniff", async () => {
    fs.writeFileSync(path.join(dir, nombre), "contenido");
    const res = await pedir(nombre);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.text()).toBe("contenido");
  });

  it.each(["../secreto.webp", "..%2Fx", "x.webp", "0f8fad5b-d9cb-469f-a165-70867728950e.png"])(
    "does not accept the client path %j",
    async (malo) => {
      expect((await pedir(malo)).status).toBe(404);
    },
  );

  it("answers 404 for a missing file or without UPLOAD_DIR", async () => {
    expect((await pedir(nombre)).status).toBe(404);
    vi.stubEnv("UPLOAD_DIR", "");
    expect((await pedir(nombre)).status).toBe(404);
  });
});
