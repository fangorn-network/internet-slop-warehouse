import { describe, expect, it } from "vitest";
import { nearlySame, searchGames } from "./search.js";

const game = (id, title, tags = [], description = "", author) =>
    ({ id, publisher: "0xabc", type: "game", payload: { title, tags, description, author } });
const games = [
    game("heartland", "Heartland Inn Express", ["hotel", "exploration"], "Walk through a chain hotel at dusk."),
    game("lunar", "Lunar Lost & Found", ["puzzle"], "Sort the moon base's lost property."),
    game("coin", "Coin rush", ["platformer", "arcade"], "Grab every coin.", "Mira"),
    game("ciudad", "Ciudad Amurallada", ["walking-town"], "A walled Caribbean town."),
];
const ids = q => searchGames(games, q).map(g => g.id);

describe("searchGames", () => {
    it("matches word starts and puts title hits first", () => {
        expect(ids("lun")).toEqual(["lunar"]);
        expect(ids("hotel")[0]).toBe("heartland");
    });
    it("forgives a typo and ignores accents and case", () => {
        expect(ids("hartland")).toEqual(["heartland"]);
        expect(ids("CIUDÁD")).toEqual(["ciudad"]);
    });
    it("searches genres and authors, not just titles", () => {
        expect(ids("action")).toEqual(["coin"]);   // arcade is in Action & arcade
        expect(ids("mira")).toEqual(["coin"]);
    });
    it("needs every word, unless nothing has them all", () => {
        expect(ids("coin hotel")).toEqual(expect.arrayContaining(["coin", "heartland"]));
        expect(ids("walled town")).toEqual(["ciudad"]);
    });
    it("returns everything for an empty query", () => {
        expect(ids("  ")).toHaveLength(4);
    });
});

describe("nearlySame", () => {
    it("allows one insert, delete, change or swap", () => {
        expect(["heartlnd", "hearltand", "heartlant", "heartlands"].every(w => nearlySame(w, "heartland"))).toBe(true);
        expect(nearlySame("hotel", "motels")).toBe(false);
    });
});
