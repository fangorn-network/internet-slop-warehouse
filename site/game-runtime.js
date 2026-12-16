const CID = /^(?:b[a-z2-7]{10,}|Qm[1-9A-HJ-NP-Za-km-z]{44})$/;
const ADDRESS = /^0x[0-9a-f]{40}$/i;

export function gameLinks(game) {
    const links = game.payload.gameLinks;
    if (!Array.isArray(links)) return [];
    const names = new Set();
    return links.slice(0, 24).filter(link => {
        if (!link || !/^[a-z][a-z0-9-]{0,63}$/.test(link.name ?? "") || names.has(link.name) ||
            typeof link.label !== "string" || !link.label.trim() || link.label.length > 80 ||
            !ADDRESS.test(link.publisher ?? "") || typeof link.repo !== "string" || !link.repo ||
            typeof link.id !== "string" || !link.id || !["pin", "follow"].includes(link.mode) ||
            !CID.test(link.baseline?.cid ?? "") || !CID.test(link.baseline?.src ?? "")) return false;
        names.add(link.name);
        return true;
    });
}

export function resolveGameLink(link, records) {
    const head = records.find(row => row.publisher.toLowerCase() === link.publisher.toLowerCase() &&
        row.repo === link.repo && row.id === link.id);
    if (head && (head.type !== "game" || head.payload["@terms"] || head.payload.paid === true)) return null;
    const publicHead = CID.test(head?.cid ?? "") && CID.test(head.payload.src ?? "");
    if (publicHead && (link.mode === "follow" || head.cid === link.baseline.cid)) return head;

    // A linked game can declare a historical snapshot. Its claimed target provenance is
    // not verified by the current catalog, so it gets its own save namespace.
    return {
        publisher: link.publisher.toLowerCase(), repo: link.repo, id: link.id, type: "game",
        cid: link.baseline.cid, linkedSnapshot: true,
        payload: { title: link.label, src: link.baseline.src, tags: [] },
    };
}

export function gameDocument(content) {
    if (typeof content?.html === "string") return content.html;
    throw new Error("Missing game entrypoint");
}
