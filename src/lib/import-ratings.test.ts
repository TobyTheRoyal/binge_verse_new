import { describe, it, expect } from "vitest";
import { parseRatings } from "./import-ratings";
describe("ratings CSV", () => {
  it("reads BOM, quotes, commas and CRLF, and converts Letterboxd stars", () => {
    expect(
      parseRatings('\uFEFFDate,Name,Year,Rating\r\n2020-03-04,"Test, ""Zwei""",2001,4.5\r\n'),
    ).toEqual([{ title: 'Test, "Zwei"', year: 2001, date: "2020-03-04", rating: 9, imdbId: null }]);
  });
  it("keeps IMDb identifiers, dates and the ten-point scale", () => {
    expect(
      parseRatings("Const,Title,Your Rating,Date Rated\ntt0123456,Film,8,2020-02-01")[0],
    ).toMatchObject({ imdbId: "tt0123456", rating: 8, date: "2020-02-01" });
  });
  it("rejects unknown and incomplete files", () => {
    expect(() => parseRatings("Name,Year\nTitle,2020")).toThrow();
    expect(() => parseRatings('Name,Year,Rating\n"Title,2020,5')).toThrow();
  });
});
