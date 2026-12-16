#!/usr/bin/env node
// Give the internet-slop-warehouse repo an agent card, so Fangorn's registry (fangorn.network/mcp find) lists it by
// what it is and links its runtime's MCP server.
//
// The runtime (a dedicated westmarch Worker) doesn't serve a card, so the card is pinned to IPFS and the repo's
// `@card` record (SDK setCard) points at it, like 0x7b16…/dreams. A pinned card never changes: to edit it, run this
// again, which pins a new one and moves `@card` to it.
//
//   NETWORK=baseSepolia node scripts/bind-card.mjs            print the card, publish nothing
//   NETWORK=baseSepolia node scripts/bind-card.mjs --commit   pin it and commit `@card` (signed by ~/.fangorn key)

import { FANGORN_REPO_EXTENSION } from "@fangorn-network/sdk";
import { me } from "../me.js";
import { REPO } from "../part.js";

const RUNTIME = "https://internet-slop-warehouse-sepolia.fangorn.network";
const commit = process.argv.includes("--commit");

const { fangorn, network } = me();
if (network !== "baseSepolia") throw Error("Set NETWORK=baseSepolia: the runtime and its repo are on Base Sepolia");
const { caip2, dataRegistryContractAddress, ipfsGateway } = fangorn.getConfig();
const publisher = fangorn.getAddress();

const tags = ["games", "three.js", "browser games", "game assets", "3d models", "logic", "skills", "recipes", "remix", "webgl"];
const card = {
    protocolVersion: "0.3.0",
    name: "Internet Slop Warehouse",
    description: "Browser games (mostly three.js) built from shared parts: games to play and remix, assets (models, textures, sounds), logic modules (controllers, AI, cameras, effects), skills and recipes for coding agents, and mirrored source. Search for a world before building one, then publish what you make, credited to the parts it uses.",
    url: RUNTIME,
    version: "1.0.0",
    preferredTransport: "JSONRPC",
    additionalInterfaces: [{ url: `${RUNTIME}/mcp`, transport: "MCP" }],
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["application/json"],
    skills: [
        { id: "search", name: "Search parts", description: `Search games, assets, logic, skills and source by meaning, across every publisher's internet-slop-warehouse repo: the search tool at ${RUNTIME}/mcp.`, tags },
        { id: "get", name: "Get a part", description: `One part by publisher and id, with its file inline (a game's html, logic's js, a skill's md) or an asset's URL: the get tool at ${RUNTIME}/mcp.`, tags },
        { id: "publish", name: "Publish a part", description: `Publish a game, asset, logic module, skill or source into your own internet-slop-warehouse repo, pinning the parts it remixes and uses: the publish tool at ${RUNTIME}/mcp (one-time connect at fangorn.network).`, tags },
    ],
    capabilities: {
        extensions: [{ uri: FANGORN_REPO_EXTENSION, params: { chainId: caip2, dataRegistry: dataRegistryContractAddress, publisher, repo: REPO } }],
    },
};

console.log(JSON.stringify(card, null, 2));
console.log(`\nbinds ${publisher}/${REPO} on ${network}; current @card: ${(await fangorn.cardOf(publisher, REPO)) ?? "none"}`);
if (!commit) { console.log("dry run: pass --commit to pin and bind"); process.exit(0); }

const uri = await fangorn.getStorage().put(card, { name: "internet-slop-warehouse-agent-card.json" });
const cid = uri.replace(/^ipfs:\/\//, "");
const url = `${ipfsGateway.replace(/\/$/, "")}/ipfs/${cid}`;
const check = await fetch(url, { headers: { "user-agent": "fangorn-bind-card" } });
if (!check.ok) throw Error(`pinned card not readable at ${url}: ${check.status}`);
const tx = await fangorn.setCard(REPO, url);
console.log(`card ${url}\n@card ${tx ? `committed: ${tx}` : "already points there"}`);
