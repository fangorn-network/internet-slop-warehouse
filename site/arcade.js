// The games side of the site: a featured game, then rows (continue playing, saved, picked for you,
// top rated, one per genre), plus the full grid, the saved list and search results.
// It only draws: the page hands in the games, what this browser remembers, and what to do on a tap.
import { categoriesFor, categoryOptions } from "./catalog.js";
import { searchGames } from "./search.js";

const CID = /^(?:b[a-z2-7]{10,}|Qm[1-9A-HJ-NP-Za-km-z]{44})$/;
const ROW = 14;

export const gameId = game => `${game.publisher}/${game.id}`;
const lower = game => gameId(game).toLowerCase();

// A publisher's own image wins; then our screenshot; then nothing (the card draws its title instead).
export function thumbnailOf(game, thumbs, gateway) {
    const own = game.payload.thumbnail;
    if (typeof own === "string" && CID.test(own) && gateway) return `${gateway}/ipfs/${own}`;
    const shot = thumbs?.[lower(game)];
    return shot ? `./thumbs/${shot.src}` : null;
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

const genreOf = game => {
    const [id] = categoriesFor(game);
    return categoryOptions([game], "game").find(([option]) => option === id)?.[1] ?? "";
};

function picture(game, ctx, className) {
    const box = el("div", className);
    const src = thumbnailOf(game, ctx.thumbs, ctx.gateway);
    if (src) {
        const img = new Image();
        img.src = src;
        img.alt = "";
        img.loading = "lazy";
        img.decoding = "async";
        img.onerror = () => { img.remove(); box.classList.add("no-picture"); };
        box.append(img);
    } else box.classList.add("no-picture");
    box.append(el("span", "picture-title", game.payload.title));
    // A stable colour per game, so title-only cards don't all look the same.
    const hue = [...game.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
    box.style.setProperty("--hue", hue);
    return box;
}

function saveButton(game, ctx, className = "save") {
    const button = el("button", className);
    button.type = "button";
    const sync = () => {
        const saved = Boolean(ctx.history.entry(game).saved);
        button.setAttribute("aria-pressed", String(saved));
        button.setAttribute("aria-label", saved ? `Remove ${game.payload.title} from saved` : `Save ${game.payload.title}`);
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z"/></svg>`;
    };
    sync();
    button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        ctx.onSave(game, !ctx.history.entry(game).saved);
        sync();
    });
    return button;
}

function card(game, ctx, note) {
    const item = el("article", "game-card");
    const link = el("a", "game-link");
    link.href = ctx.linkTo(game);
    link.addEventListener("click", event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
        event.preventDefault();
        ctx.onPlay(game);
    });
    link.append(picture(game, ctx, "game-picture"));
    const text = el("span", "game-text");
    text.append(el("strong", "game-title", game.payload.title));
    const [up] = ctx.tally(game);
    // The author only for mirrored games: on the warehouse's own games it's just the warehouse again.
    const author = game.payload.origin && game.payload.author ? `by ${game.payload.author}` : null;
    const details = [note ?? genreOf(game), author, up ? `${up} like${up === 1 ? "" : "s"}` : null].filter(Boolean);
    text.append(el("span", "game-details", details.join(", ")));
    link.append(text);
    item.append(link, saveButton(game, ctx));
    if (ctx.history.entry(game).played) item.classList.add("played");
    return item;
}

function row(title, games, ctx, { more, notes } = {}) {
    if (!games.length) return null;
    const section = el("section", "shelf");
    const head = el("div", "shelf-head");
    head.append(el("h2", null, title));
    if (more) {
        const link = el("button", "shelf-more", "See all");
        link.type = "button";
        link.addEventListener("click", more);
        head.append(link);
    }
    const track = el("div", "shelf-track");
    track.setAttribute("role", "list");
    for (const game of games.slice(0, ROW)) {
        const item = card(game, ctx, notes?.get(game));
        item.setAttribute("role", "listitem");
        track.append(item);
    }
    const scroller = el("div", "shelf-scroller");
    for (const [label, direction] of [["Scroll left", -1], ["Scroll right", 1]]) {
        const button = el("button", `shelf-arrow shelf-arrow-${direction < 0 ? "left" : "right"}`);
        button.type = "button";
        button.setAttribute("aria-label", `${label}: ${title}`);
        button.tabIndex = -1;
        button.addEventListener("click", () => track.scrollBy({ left: direction * track.clientWidth * 0.85, behavior: "smooth" }));
        scroller.append(button);
    }
    scroller.prepend(track);
    section.append(head, scroller);
    return section;
}

function featured(pick, ctx) {
    if (!pick) return null;
    const { game, reason } = pick;
    const section = el("section", "featured");
    const link = el("a", "featured-picture");
    link.href = ctx.linkTo(game);
    link.setAttribute("aria-label", `Play ${game.payload.title}`);
    link.addEventListener("click", event => { event.preventDefault(); ctx.onPlay(game); });
    link.append(picture(game, ctx, "game-picture"));
    const text = el("div", "featured-text");
    text.append(el("p", "featured-reason", reason));
    text.append(el("h1", "featured-title", game.payload.title));
    text.append(el("p", "featured-description", game.payload.description));
    const actions = el("div", "featured-actions");
    const play = el("button", "play-button", "Play");
    play.type = "button";
    play.addEventListener("click", () => ctx.onPlay(game));
    const save = saveButton(game, ctx, "save save-large");
    save.append(el("span", "save-label", "Save"));
    actions.append(play, save);
    text.append(actions);
    section.append(link, text);
    return section;
}

function grid(games, ctx) {
    const list = el("div", "game-grid");
    list.setAttribute("role", "list");
    for (const game of games) {
        const item = card(game, ctx);
        item.setAttribute("role", "listitem");
        list.append(item);
    }
    return list;
}

function heading(title, ctx, detail) {
    const head = el("div", "arcade-heading");
    const back = el("button", "back-link", "All rows");
    back.type = "button";
    back.addEventListener("click", () => ctx.onNavigate({ view: "home" }));
    head.append(back, el("h1", null, title));
    if (detail) head.append(el("p", "arcade-detail", detail));
    return head;
}

const byRating = ctx => (a, b) => {
    const [ua, da] = ctx.tally(a), [ub, db] = ctx.tally(b);
    return (ub - db) - (ua - da) || ub - ua || a.payload.title.localeCompare(b.payload.title);
};

function sorted(games, sort, ctx) {
    const list = [...games];
    if (sort === "title") return list.sort((a, b) => a.payload.title.localeCompare(b.payload.title));
    if (sort === "unplayed") return list.filter(g => !ctx.history.entry(g).played).sort(byRating(ctx));
    return list.sort(byRating(ctx));
}

function chips(ctx) {
    const bar = el("div", "chips");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Genre");
    for (const [id, label, count] of categoryOptions(ctx.games, "game")) {
        const chip = el("button", "chip");
        chip.type = "button";
        chip.setAttribute("aria-pressed", String((ctx.category ?? "all") === id));
        chip.append(el("span", null, id === "all" ? "All" : label), el("span", "chip-count", String(count)));
        chip.addEventListener("click", () => ctx.onNavigate({ view: "all", category: id, sort: ctx.sort }));
        bar.append(chip);
    }
    const sort = el("select", "sort");
    sort.setAttribute("aria-label", "Sort");
    for (const [value, label] of [["top", "Top rated"], ["unplayed", "Not played yet"], ["title", "A to Z"]]) {
        const option = el("option", null, label);
        option.value = value;
        option.selected = (ctx.sort ?? "top") === value;
        sort.append(option);
    }
    sort.addEventListener("change", () => ctx.onNavigate({ view: "all", category: ctx.category, sort: sort.value }));
    const tools = el("div", "grid-tools");
    tools.append(bar, sort);
    return tools;
}

function empty(title, body, action) {
    const box = el("div", "arcade-empty");
    box.append(el("p", "arcade-empty-title", title), el("p", null, body));
    if (action) box.append(action);
    return box;
}

// The search results: words first, then anything only /search (by meaning) found.
export function searchResults(games, query, semanticIds) {
    const hits = searchGames(games, query);
    if (!semanticIds?.length) return hits;
    const seen = new Set(hits);
    const extra = semanticIds.map(id => games.find(g => gameId(g) === id)).filter(g => g && !seen.has(g));
    return [...hits, ...extra];
}

export function renderArcade(root, ctx) {
    const games = ctx.games;
    const byKey = new Map(games.map(g => [JSON.stringify([g.publisher.toLowerCase(), g.repo ?? "internet-slop-warehouse", g.id]), g]));
    const fromKeys = keys => keys.map(k => byKey.get(k)).filter(Boolean);
    const parts = [];
    const query = ctx.query?.trim();

    if (query) {
        const hits = searchResults(games, query, ctx.semanticIds);
        parts.push(heading(`Results for “${query}”`, ctx, hits.length ? `${hits.length} game${hits.length === 1 ? "" : "s"}` : null));
        if (hits.length) parts.push(grid(hits, ctx));
        else {
            const browse = el("button", "play-button", "Browse all games");
            browse.type = "button";
            browse.addEventListener("click", () => ctx.onNavigate({ view: "all", clear: true }));
            parts.push(empty(`No games match “${query}”.`, "Try fewer words, or a genre like puzzle, arcade or exploration.", browse));
        }
        if (ctx.partsFound) {
            const link = el("a", "parts-hint", `${ctx.partsFound} building part${ctx.partsFound === 1 ? "" : "s"} also match: see them on the builders page`);
            link.href = ctx.buildersLink(query);
            parts.push(link);
        }
    } else if (ctx.view === "saved") {
        const saved = fromKeys(ctx.history.saved());
        parts.push(heading("Saved games", ctx, saved.length ? `${saved.length} saved in this browser` : null));
        parts.push(saved.length ? grid(saved, ctx)
            : empty("Nothing saved yet.", "Tap the heart on any game to keep it here. Saved games stay in this browser."));
    } else if (ctx.view === "all") {
        const list = sorted(games.filter(g => (ctx.category ?? "all") === "all" || categoriesFor(g).includes(ctx.category)), ctx.sort, ctx);
        parts.push(heading("All games", ctx));
        parts.push(chips(ctx));
        parts.push(list.length ? grid(list, ctx)
            : empty("You've played everything here.", "Switch the sort to see them all again."));
    } else {
        const picks = ctx.picks ?? [];
        const top = [...games].sort(byRating(ctx));
        const hero = picks[0] ?? (top[0] && { game: top[0], reason: "Top rated" });
        parts.push(featured(hero, ctx));
        const recent = fromKeys(ctx.history.recent());
        parts.push(row("Continue playing", recent, ctx));
        parts.push(row("Saved", fromKeys(ctx.history.saved()), ctx, { more: () => ctx.onNavigate({ view: "saved" }) }));
        const picked = picks.slice(1).map(p => p.game);
        parts.push(row("Picked for you", picked, ctx));
        parts.push(row("Top rated", top, ctx, { more: () => ctx.onNavigate({ view: "all", sort: "top" }) }));
        for (const [id, label, count] of categoryOptions(games, "game")) {
            if (id === "all" || id === "other" || count < 3) continue;
            parts.push(row(label, sorted(games.filter(g => categoriesFor(g).includes(id)), "top", ctx), ctx, {
                more: () => ctx.onNavigate({ view: "all", category: id }),
            }));
        }
        const all = el("button", "all-games", `Browse all ${games.length} games`);
        all.type = "button";
        all.addEventListener("click", () => ctx.onNavigate({ view: "all" }));
        parts.push(all);
    }
    root.replaceChildren(...parts.filter(Boolean));
}
