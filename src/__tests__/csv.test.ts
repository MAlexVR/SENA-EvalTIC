import { describe, it, expect } from "vitest";
import { celdaCsv } from "@/lib/csv";

describe("CSV cells never start a formula", () => {
  it.each(["=1+1", "+1", "-1", "@a", "\ta", "\ra", "\n=1", "＝1+1", "＋1", "－1", "＠a"])(
    "prefixes %j",
    (texto) => expect(celdaCsv(texto)).toBe(`"'${texto}"`),
  );

  it("leaves names and numbers alone", () => {
    expect(celdaCsv('Ana "La" Ruiz')).toBe('"Ana ""La"" Ruiz"');
    expect(celdaCsv(-1)).toBe('"-1"');
  });
});
