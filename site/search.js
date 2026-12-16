// Finding games by what people type: word starts ("lun" finds Lunar), small typos ("hartland"),
// and fields beyond the title (tags, genres, the author). Every word typed has to match somewhere;
// if nothing matches all of them, games matching most of them come back instead.
import { categoriesFor } from "./catalog.js";

const GENRE_WORDS = {
    action: "action arcade", adventure: "adventure exploration explore", survival: "survival crafting",
    puzzle: "puzzle strategy", platformer: "platformer racing", simulation: "simulation sandbox cozy", other: "",
};
const FIELDS = [["title", 6], ["tags", 3], ["genre", 2], ["author", 2], ["description", 1]];

export const words = text => String(text ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/).filter(Boolean);

function indexOf(game) {
    const p = game.payload;
    return {
        title: words(p.title),
        tags: (p.tags ?? []).flatMap(words),
        genre: categoriesFor(game).flatMap(id => words(GENRE_WORDS[id] ?? id)),
        author: words(p.author ?? "").concat(game.publisher.toLowerCase()),
        description: words(p.description),
    };
}

// One edit (insert, delete, change, or swap two letters) apart: enough for most typos.
export function nearlySame(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    const [long, short] = a.length > b.length ? [a, b] : [b, a];
    return long.slice(i + 1) === short.slice(i);
}

// How well one typed word matches a list of a field's words: 1 exact or a word start, 0.6 a typo, 0.
function match(term, list) {
    let best = 0;
    for (const word of list) {
        if (word === term || (term.length >= 2 && word.startsWith(term))) return 1;
        if (term.length >= 4 && (nearlySame(term, word) || (word.length > term.length && nearlySame(term, word.slice(0, term.length))))) best = 0.6;
        else if (term.length >= 4 && word.length >= 4 && word.includes(term)) best = Math.max(best, 0.5);
    }
    return best;
}

const cache = new WeakMap();
export function searchGames(games, query) {
    const terms = words(query);
    if (!terms.length) return games;
    const scored = games.map(game => {
        let index = cache.get(game);
        if (!index) cache.set(game, index = indexOf(game));
        let total = 0, matched = 0;
        for (const term of terms) {
            let best = 0;
            for (const [field, weight] of FIELDS) best = Math.max(best, match(term, index[field]) * weight);
            if (best) matched++;
            total += best;
        }
        return { game, total, matched };
    }).filter(row => row.matched);
    const all = scored.filter(row => row.matched === terms.length);
    return (all.length ? all : scored)
        .sort((a, b) => b.matched - a.matched || b.total - a.total || a.game.payload.title.localeCompare(b.game.payload.title))
        .map(row => row.game);
}
