import { MAPS, MAP_BY_ID, UNIT_BY_ID, UNITS } from "./game-data.js";
import {
  HAND_LIMIT,
  canDraw,
  createGame,
  drawAction,
  destroyOpponentHandUnit,
  getController,
  getLegalPlacements,
  getMap,
  getTopPiece,
  getUnit,
  placeAction,
} from "./game-engine.js";

const STORAGE_KEY = "határvidek-game-v1";
const elements = {
  mapSelect: document.querySelector("#map-select"),
  newGame: document.querySelector("#new-game"),
  turnLabel: document.querySelector("#turn-label"),
  turnTitle: document.querySelector("#turn-title"),
  turnDescription: document.querySelector("#turn-description"),
  drawAction: document.querySelector("#draw-action"),
  boardTitle: document.querySelector("#board-title"),
  missionLabel: document.querySelector("#mission-label"),
  boardAnnouncement: document.querySelector("#board-announcement"),
  pendingChoice: document.querySelector("#pending-choice"),
  graveyardList: document.querySelector("#graveyard-list"),
  board: document.querySelector("#game-board"),
  victoryBanner: document.querySelector("#victory-banner"),
  victoryTitle: document.querySelector("#victory-title"),
  victoryDescription: document.querySelector("#victory-description"),
  victoryNewGame: document.querySelector("#victory-new-game"),
  playerSummaries: document.querySelector("#player-summaries"),
  handTitle: document.querySelector("#hand-title"),
  handCount: document.querySelector("#hand-count"),
  handHint: document.querySelector("#hand-hint"),
  handCards: document.querySelector("#hand-cards"),
  revealHand: document.querySelector("#reveal-hand"),
  gameLog: document.querySelector("#game-log"),
};

function upgradeSavedGame(saved) {
  saved.pendingChoice ||= null;
  saved.graveyard ||= [];
  const boardPieces = Object.values(saved.board || {}).flat();

  for (const player of saved.players) {
    player.hand ||= [];
    player.deck ||= [];
    const playerPieces = [
      ...player.hand,
      ...player.deck,
      ...boardPieces.filter((piece) => piece.owner === player.id),
      ...saved.graveyard
        .filter((entry) => entry.owner === player.id)
        .map((entry) => entry.piece),
    ];
    const existingTypes = new Set(playerPieces.map((piece) => piece.typeId));

    for (const unit of UNITS) {
      if (existingTypes.has(unit.id)) continue;
      const unitIndex = UNITS.indexOf(unit);
      for (let copy = 0; copy < 3; copy += 1) {
        const piece = {
          instanceId: player.id + "-" + (unitIndex * 3 + copy + 1),
          typeId: unit.id,
          owner: player.id,
        };
        const insertAt = Math.floor(Math.random() * (player.deck.length + 1));
        player.deck.splice(insertAt, 0, piece);
      }
    }
  }
  return saved;
}

function loadSavedGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.version === 1 && MAP_BY_ID[saved.mapId] && saved.players?.length === 2) {
      return upgradeSavedGame(saved);
    }
  } catch {
    // Missing or unreadable local save: start a new match.
  }
  return createGame();
}

let game = loadSavedGame();
let selectedCardId = null;
let handRevealed = false;
let selectionMessage = "";
let boardEffect = null;
let boardEffectTimer = null;

function saveGame() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
  } catch {
    // The match remains playable when browser storage is disabled.
  }
}

function svgElement(name, attributes = {}, text = null) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  if (text !== null) element.textContent = text;
  return element;
}

function getSelectedCard() {
  return game.players[game.activePlayerId].hand.find(
    (piece) => piece.instanceId === selectedCardId,
  );
}

function hasStrengthRestriction(node) {
  return node.minStrength !== null || node.maxStrength !== null;
}

function strengthRuleLabel(node) {
  if (node.minStrength !== null && node.maxStrength !== null) {
    return "ERŐ " + node.minStrength + "–" + node.maxStrength;
  }
  if (node.minStrength !== null) return "ERŐ " + node.minStrength + "+";
  return "ERŐ ≤" + node.maxStrength;
}

function unitStrengthLabel(unit) {
  return unit.strength === 0 ? "JOKER" : "ERŐ " + unit.strength;
}

function renderPlayerSummaries() {
  elements.playerSummaries.replaceChildren();
  for (const player of game.players) {
    const card = document.createElement("div");
    card.className = "player-summary player-" + player.id;
    if (player.id === game.activePlayerId && game.status === "playing") {
      card.classList.add("is-active");
    }
    if (boardEffect?.medalsGained > 0 && boardEffect.playerId === player.id) {
      card.classList.add("is-awarded");
    }

    const topLine = document.createElement("div");
    topLine.className = "summary-topline";
    const name = document.createElement("span");
    name.className = "summary-name";
    name.textContent = player.marker + " " + player.shortName;
    const medalCount = document.createElement("span");
    medalCount.className = "summary-medals";
    medalCount.textContent = "✦ " + player.medals;
    topLine.append(name, medalCount);

    const stats = document.createElement("div");
    stats.className = "summary-stats";
    stats.textContent =
      "Kéz " + player.hand.length + " / " + HAND_LIMIT + " · Készlet " + player.deck.length;
    card.append(topLine, stats);
    elements.playerSummaries.append(card);
  }
}

function renderHand() {
  const player = game.players[game.activePlayerId];
  elements.handTitle.textContent = player.shortName + " egységei";
  elements.handCount.textContent = player.hand.length + " / " + HAND_LIMIT;
  elements.handCards.replaceChildren();
  elements.pendingChoice.replaceChildren();

  if (game.pendingChoice) {
    const pending = game.pendingChoice;
    const targetPlayer = game.players[pending.opponentId];
    elements.handTitle.textContent = game.players[pending.playerId].shortName + " célpontválasztása";
    elements.handCount.textContent = targetPlayer.hand.length + " célpont";
    elements.handHint.textContent =
      "A Kémfutár hatása: válassz egy lapot az ellenfél felfedett kezéből. A lap a temetőbe kerül.";
    elements.revealHand.hidden = true;
    elements.pendingChoice.hidden = false;
    elements.handCards.hidden = true;

    for (const piece of targetPlayer.hand) {
      const unit = UNIT_BY_ID[piece.typeId];
      const card = document.createElement("button");
      card.type = "button";
      card.className = "unit-card choice-unit";
      card.setAttribute("aria-label", unit.name + " kiválasztása megsemmisítésre");

      const art = document.createElement("img");
      art.className = "unit-symbol unit-art";
      art.src = unit.image;
      art.alt = "";
      art.draggable = false;
      const name = document.createElement("span");
      name.className = "unit-name";
      name.textContent = unit.name;
      const strength = document.createElement("span");
      strength.className = "unit-strength";
      strength.textContent = unitStrengthLabel(unit);
      card.append(art, name, strength);

      if (unit.ability) {
        const ability = document.createElement("span");
        ability.className = "unit-ability";
        ability.textContent = unit.ability.description;
        card.append(ability);
      }

      card.addEventListener("click", () => {
        if (!destroyOpponentHandUnit(game, piece.instanceId)) return;
        selectedCardId = null;
        handRevealed = false;
        selectionMessage = "";
        saveGame();
        render();
      });
      elements.pendingChoice.append(card);
    }
    return;
  }

  elements.pendingChoice.hidden = true;
  elements.handCards.hidden = false;

  const finished = game.status !== "playing";
  elements.revealHand.hidden = finished || handRevealed;
  elements.revealHand.textContent = "Mutasd a körömet";
  elements.handHint.textContent = "";

  if (finished) {
    elements.handHint.textContent = "A játszma véget ért.";
    return;
  }

  if (!handRevealed) {
    elements.handHint.textContent =
      "Add át az eszközt a " + player.shortName + " oldal játékosának, majd fedd fel a kezét.";
    return;
  }

  const selectedPiece = getSelectedCard();
  if (selectedPiece) {
    const count = getLegalPlacements(game, player.id, selectedPiece.instanceId).length;
    elements.handHint.textContent =
      count > 0
        ? "Válassz egy kiemelt mezőt a lehelyezéshez."
        : "Ez az egység most nem helyezhető le. Húzhatsz két másikat.";
  } else {
    elements.handHint.textContent = selectionMessage || "Válassz egységet, vagy húzz kettőt.";
  }

  for (const piece of player.hand) {
    const unit = UNIT_BY_ID[piece.typeId];
    const card = document.createElement("button");
    card.type = "button";
    card.className = "unit-card";
    card.classList.toggle("is-selected", piece.instanceId === selectedCardId);
    card.setAttribute(
      "aria-pressed",
      piece.instanceId === selectedCardId ? "true" : "false",
    );
    card.setAttribute("aria-label", unit.name + ", " + unitStrengthLabel(unit));

    const symbol = document.createElement("img");
    symbol.className = "unit-symbol unit-art";
    symbol.src = unit.image;
    symbol.alt = "";
    symbol.draggable = false;
    const name = document.createElement("span");
    name.className = "unit-name";
    name.textContent = unit.name;
    const strength = document.createElement("span");
    strength.className = "unit-strength";
    strength.textContent = unitStrengthLabel(unit);
    card.append(symbol, name, strength);

    if (unit.ability) {
      const ability = document.createElement("span");
      ability.className = "unit-ability";
      ability.textContent = unit.ability.description;
      card.append(ability);
    }

    card.addEventListener("click", () => {
      selectedCardId = selectedCardId === piece.instanceId ? null : piece.instanceId;
      selectionMessage = selectedCardId ? "" : "Válassz egységet, vagy húzz kettőt.";
      render();
    });
    elements.handCards.append(card);
  }
}

function pointFor(node, scale) {
  return { x: 50 + node.x * scale, y: 65 + node.y * scale };
}

function renderBoard() {
  const map = getMap(game);
  const awardedRegionIds = new Set(boardEffect?.regionIds || []);
  const scale = 178;
  const maxX = map.baseColumns + 1;
  const viewWidth = 100 + maxX * scale;
  const viewHeight = map.rows * scale;
  elements.board.setAttribute("viewBox", "0 0 " + viewWidth + " " + viewHeight);
  elements.board.replaceChildren();

  if (map.backgroundImage) {
    elements.board.append(
      svgElement("image", {
        x: 0,
        y: 0,
        width: viewWidth,
        height: viewHeight,
        href: map.backgroundImage,
        preserveAspectRatio: "xMidYMid slice",
        class: "map-background",
        "aria-hidden": "true",
      }),
      svgElement("rect", {
        x: 0,
        y: 0,
        width: viewWidth,
        height: viewHeight,
        class: "map-background-tint",
        "aria-hidden": "true",
      }),
    );
  }

  const regionLayer = svgElement("g", { "aria-hidden": "true" });
  for (const region of map.regions) {
    const points = region.boundary.map((id) => {
      const node = map.nodes.find((candidate) => candidate.id === id);
      const point = pointFor(node, scale);
      return point.x + "," + point.y;
    });
    const controlled = region.boundary.every((id) => getController(game, id) === 0)
      ? 0
      : region.boundary.every((id) => getController(game, id) === 1)
        ? 1
        : null;
    const remaining = game.remainingMedals[region.id] || 0;
    const polygon = svgElement("polygon", {
      points: points.join(" "),
      class:
        "region-shape" +
        (controlled === null ? "" : " region-controlled-" + controlled) +
        (remaining === 0 ? " region-claimed" : "") +
        (awardedRegionIds.has(region.id) ? " is-awarded" : ""),
    });
    regionLayer.append(polygon);

    const center = region.boundary.reduce(
      (total, id) => {
        const node = map.nodes.find((candidate) => candidate.id === id);
        const point = pointFor(node, scale);
        total.x += point.x / region.boundary.length;
        total.y += point.y / region.boundary.length;
        return total;
      },
      { x: 0, y: 0 },
    );
    const badge = svgElement("g", {
      class:
        "region-badge" +
        (awardedRegionIds.has(region.id) ? " is-awarded team-" + boardEffect.playerId : ""),
    });
    badge.append(
      svgElement("circle", { cx: center.x, cy: center.y, r: 18 }),
      svgElement("text", { x: center.x, y: center.y + 5 }, remaining ? "✦ " + remaining : "✓"),
    );
    regionLayer.append(badge);
  }
  elements.board.append(regionLayer);

  const lineLayer = svgElement("g", { "aria-hidden": "true" });
  for (const [first, second] of map.edges) {
    const firstPoint = pointFor(map.nodes.find((node) => node.id === first), scale);
    const secondPoint = pointFor(map.nodes.find((node) => node.id === second), scale);
    lineLayer.append(
      svgElement("line", {
        x1: firstPoint.x,
        y1: firstPoint.y,
        x2: secondPoint.x,
        y2: secondPoint.y,
        class: "path-line",
      }),
    );
  }
  elements.board.append(lineLayer);

  const selected = getSelectedCard();
  const legalTargets =
    selected && handRevealed
      ? new Set(getLegalPlacements(game, game.activePlayerId, selected.instanceId))
      : new Set();
  const nodeLayer = svgElement("g");

  for (const node of map.nodes) {
    const point = pointFor(node, scale);
    const topPiece = getTopPiece(game, node.id);
    const owner = getController(game, node.id);
    const legal = legalTargets.has(node.id);
    const specialBase = node.type === "base" && hasStrengthRestriction(node);
    const group = svgElement("g", {
      class:
        "map-node " +
        (node.type === "headquarters" ? "headquarters" : "base-node") +
        (owner === null ? "" : " owner-" + owner) +
        (legal ? " is-legal-target" : "") +
        (specialBase ? " strength-gate" : ""),
      tabindex: legal ? "0" : "-1",
      role: "button",
      "aria-label":
        node.label +
        (node.minStrength !== null ? ", legalább " + node.minStrength + " erő szükséges" : "") +
        (node.maxStrength !== null ? ", legfeljebb " + node.maxStrength + " erő szükséges" : "") +
        (topPiece ? ", irányítja: " + game.players[owner].shortName : ", üres"),
      "aria-disabled": legal ? "false" : "true",
    });
    group.append(
      svgElement("circle", { cx: point.x, cy: point.y, r: node.type === "headquarters" ? 37 : 31, class: "node-halo" }),
      svgElement("circle", {
        cx: point.x,
        cy: point.y,
        r: node.type === "headquarters" ? 28 : 23,
        class: "node-surface",
      }),
    );

    if (topPiece) {
      group.append(
        svgElement("image", {
          x: point.x - 26,
          y: point.y - 26,
          width: 52,
          height: 52,
          href: getUnit(topPiece).image,
          class: "node-unit-art",
          preserveAspectRatio: "xMidYMid meet",
        }),
      );
      if (game.board[node.id].length > 1) {
        group.append(
          svgElement("circle", { cx: point.x + 19, cy: point.y + 19, r: 11, class: "stack-badge" }),
          svgElement(
            "text",
            { x: point.x + 19, y: point.y + 23, class: "stack-count", "text-anchor": "middle" },
            String(game.board[node.id].length),
          ),
        );
      }
    } else {
      if (specialBase) {
        const tower = svgElement("g", { class: "tower-emblem", "aria-hidden": "true" });
        tower.append(
          svgElement("path", {
            d: `M ${point.x - 12} ${point.y - 7} v-8 h5 v4 h4 v-4 h5 v4 h4 v-4 h5 v8 z`,
            class: "tower-battlements",
          }),
          svgElement("rect", {
            x: point.x - 9,
            y: point.y - 7,
            width: 18,
            height: 22,
            rx: 2,
            class: "tower-body",
          }),
          svgElement("path", {
            d: `M ${point.x - 3} ${point.y + 15} v-7 a3 3 0 0 1 6 0 v7 z`,
            class: "tower-door",
          }),
        );
        group.append(tower);
      } else {
        group.append(
          svgElement(
            "text",
            { x: point.x, y: point.y + 6, class: "node-empty-symbol", "text-anchor": "middle" },
            node.type === "headquarters" ? "⌂" : "·",
          ),
        );
      }
    }

    if (boardEffect?.nodeId === node.id) {
      if (boardEffect.kind === "placement") {
        group.append(
          svgElement("circle", {
            cx: point.x,
            cy: point.y,
            r: 29,
            class: "placement-ring team-" + boardEffect.playerId,
            "aria-hidden": "true",
          }),
        );
      } else if (boardEffect.kind === "capture") {
        const clashPosition = svgElement("g", {
          transform: `translate(${point.x} ${point.y})`,
          "aria-hidden": "true",
        });
        const clash = svgElement("g", { class: "sword-clash" });
        clash.append(
          svgElement("path", { d: "M -15 -17 L 14 12 M -19 -12 L -10 -21 M 10 8 L 18 16", class: "sword-blade" }),
          svgElement("path", { d: "M 15 -17 L -14 12 M 19 -12 L 10 -21 M -10 8 L -18 16", class: "sword-blade" }),
        );
        clashPosition.append(clash);
        group.append(clashPosition);
      }
    }

    const shortLabel =
      node.type === "headquarters"
        ? (node.homeOf === 0 ? "TÜRKIZ" : "KORALL")
        : specialBase
          ? strengthRuleLabel(node)
          : node.label.replace("Bázis ", "");
    group.append(
      svgElement(
        "text",
        { x: point.x, y: point.y + 48, class: "node-label", "text-anchor": "middle" },
        shortLabel,
      ),
    );

    const title = svgElement(
      "title",
      {},
      node.label +
        (specialBase ? " · " + strengthRuleLabel(node).toLowerCase() : "") +
        (topPiece ? " · " + getUnit(topPiece).name : ""),
    );
    group.prepend(title);
    group.addEventListener("click", () => handleNodeClick(node.id));
    group.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleNodeClick(node.id);
      }
    });
    nodeLayer.append(group);
  }
  elements.board.append(nodeLayer);
}

function renderHistory() {
  elements.gameLog.replaceChildren();
  for (const entry of game.history) {
    const item = document.createElement("li");
    item.textContent = entry;
    elements.gameLog.append(item);
  }
}

function renderTurnPanel() {
  const activePlayer = game.players[game.activePlayerId];
  elements.turnLabel.textContent = "LÉPÉS " + game.turnNumber;
  elements.turnTitle.textContent =
    game.status === "finished"
      ? game.players[game.winnerId].shortName + " nyert"
      : game.pendingChoice
        ? "Kémfutár: célpontválasztás"
        : activePlayer.name + " következik";
  elements.turnDescription.textContent =
    game.status === "finished"
      ? game.winReason === "headquarters"
        ? "Az ellenfél főhadiszállása elesett."
        : game.winReason === "medals"
          ? "Összegyűlt a pálya kitüntetéscélja."
          : "A kitüntetések alapján dőlt el a játék."
      : game.pendingChoice
        ? "Válassz egy lapot az ellenfél kezéből, mielőtt a kör továbbadódik."
        : handRevealed
          ? "Válassz: húzz két egységet, vagy helyezz le egyet."
          : "Add át az eszközt a következő játékosnak.";
  elements.drawAction.disabled =
    game.status !== "playing" || !handRevealed || !canDraw(game, game.activePlayerId);
}

function renderVictory() {
  const finished = game.status === "finished";
  elements.victoryBanner.hidden = !finished;
  if (!finished) return;

  const winner = game.players[game.winnerId];
  elements.victoryBanner.dataset.team = String(winner.id);
  elements.victoryTitle.textContent = winner.name + " győzött!";
  elements.victoryDescription.textContent =
    game.winReason === "headquarters"
      ? "Elfoglalta az ellenfél főhadiszállását."
      : game.winReason === "medals"
        ? "Összegyűjtötte a pálya kitüntetéscélját."
        : "A játszma a kitüntetések alapján dőlt el.";
}

function renderBoardAnnouncement() {
  const gained = boardEffect?.medalsGained || 0;
  elements.boardAnnouncement.hidden = gained === 0;
  elements.boardAnnouncement.className = "board-announcement";
  if (gained === 0) return;

  const player = game.players[boardEffect.playerId];
  elements.boardAnnouncement.classList.add("is-visible", "team-" + player.id);
  elements.boardAnnouncement.textContent =
    player.shortName + " +" + gained + " kitüntetést szerzett!";
}

function renderGraveyard() {
  elements.graveyardList.replaceChildren();
  const graveyard = game.graveyard || [];
  if (graveyard.length === 0) {
    const empty = document.createElement("li");
    empty.className = "graveyard-empty";
    empty.textContent = "A temető egyelőre üres.";
    elements.graveyardList.append(empty);
    return;
  }

  for (const entry of graveyard) {
    const unit = UNIT_BY_ID[entry.piece.typeId];
    const item = document.createElement("li");
    item.className = "graveyard-entry";
    item.classList.add("player-" + entry.owner);
    const art = document.createElement("img");
    art.src = unit.image;
    art.alt = "";
    const details = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = unit.name;
    const owner = document.createElement("span");
    owner.textContent =
      unitStrengthLabel(unit) + " · " + game.players[entry.owner].shortName + " lapja";
    details.append(name, owner);
    if (unit.ability) {
      const ability = document.createElement("span");
      ability.textContent = unit.ability.description;
      details.append(ability);
    }
    item.append(art, details);
    elements.graveyardList.append(item);
  }
}

function render() {
  const map = getMap(game);
  elements.boardTitle.textContent = map.name;
  elements.missionLabel.textContent = "Cél: " + map.medalGoal + " kitüntetés";
  renderTurnPanel();
  renderPlayerSummaries();
  renderHand();
  renderBoard();
  renderVictory();
  renderBoardAnnouncement();
  renderHistory();
  renderGraveyard();
}

function handleNodeClick(nodeId) {
  if (game.status !== "playing" || !handRevealed) return;
  if (!selectedCardId) {
    selectionMessage = "Előbb válassz egy egységet a kezedből.";
    render();
    return;
  }

  const map = getMap(game);
  const targetNode = map.nodes.find((node) => node.id === nodeId);
  const playerId = game.activePlayerId;
  const medalsBefore = game.players[playerId].medals;
  const remainingBefore = { ...game.remainingMedals };
  const previousPiece = getTopPiece(game, nodeId);
  const previousOwner = getController(game, nodeId);
  const placed = placeAction(game, selectedCardId, nodeId);
  if (!placed) {
    selectionMessage = "Ez a mező most nem érvényes célpont.";
    render();
    return;
  }

  selectedCardId = null;
  handRevealed = false;
  selectionMessage = "";
  const regionIds = Object.entries(remainingBefore)
    .filter(([regionId, medals]) => medals > 0 && game.remainingMedals[regionId] === 0)
    .map(([regionId]) => regionId);
  boardEffect = {
    nodeId,
    kind:
      previousPiece && previousOwner !== playerId
        ? "capture"
        : !previousPiece && targetNode?.type === "base"
          ? "placement"
          : null,
    playerId,
    medalsGained: game.players[playerId].medals - medalsBefore,
    regionIds,
  };
  window.clearTimeout(boardEffectTimer);
  boardEffectTimer = window.setTimeout(() => {
    boardEffect = null;
    render();
  }, 2600);
  saveGame();
  render();
}

function startNewGame() {
  window.clearTimeout(boardEffectTimer);
  boardEffect = null;
  game = createGame(elements.mapSelect.value);
  selectedCardId = null;
  handRevealed = false;
  selectionMessage = "";
  saveGame();
  render();
}

for (const map of MAPS) {
  const option = document.createElement("option");
  option.value = map.id;
  option.textContent = map.name;
  elements.mapSelect.append(option);
}
elements.mapSelect.value = game.mapId;
elements.newGame.addEventListener("click", startNewGame);
elements.victoryNewGame.addEventListener("click", startNewGame);
elements.revealHand.addEventListener("click", () => {
  handRevealed = true;
  selectionMessage = "Válassz egységet, vagy húzz kettőt.";
  render();
});
elements.drawAction.addEventListener("click", () => {
  if (!handRevealed || !drawAction(game)) return;
  selectedCardId = null;
  handRevealed = false;
  selectionMessage = "";
  saveGame();
  render();
});

saveGame();
render();
