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
import {
  createPeer,
  createRoomCode,
  gameViewForPlayer,
  normalizePlayerName,
  normalizeRoomCode,
} from "./multiplayer.js";

const STORAGE_KEY = "határvidek-game-v1";
const PLAYER_NAME_KEY = "határvidek-player-name-v1";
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
let multiplayerSession = null;
let localPlayerId = null;
let awaitingHostAction = false;
let multiplayerStatus = "";

const lobbyElements = {};

function saveGame() {
  if (multiplayerSession) return;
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
  const playerId = multiplayerSession ? localPlayerId : game.activePlayerId;
  return game.players[playerId]?.hand.find(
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
    const handCount = player.hiddenHandCount ?? player.hand.length;
    const deckCount = player.hiddenDeckCount ?? player.deck.length;
    stats.textContent =
      "Kéz " + handCount + " / " + HAND_LIMIT + " · Készlet " + deckCount;
    card.append(topLine, stats);
    elements.playerSummaries.append(card);
  }
}

function renderHand() {
  const viewerPlayerId = multiplayerSession && localPlayerId !== null
    ? localPlayerId
    : game.activePlayerId;
  const player = game.players[viewerPlayerId];
  const isViewersTurn =
    !multiplayerSession ||
    localPlayerId === null ||
    game.activePlayerId === localPlayerId;
  elements.handTitle.textContent = player.shortName + " egységei";
  elements.handCount.textContent = player.hand.length + " / " + HAND_LIMIT;
  elements.handCards.replaceChildren();
  elements.pendingChoice.replaceChildren();

  if (multiplayerSession && !isViewersTurn) {
    elements.revealHand.hidden = true;
    elements.pendingChoice.hidden = true;
    elements.handCards.hidden = true;
    elements.handHint.textContent =
      game.players[game.activePlayerId].name + " lépésére vársz.";
    return;
  }

  if (awaitingHostAction) {
    elements.revealHand.hidden = true;
    elements.pendingChoice.hidden = true;
    elements.handCards.hidden = true;
    elements.handHint.textContent = "A másik játékos jóváhagyására várunk…";
    return;
  }

  if (game.pendingChoice && (!multiplayerSession || game.pendingChoice.playerId === localPlayerId)) {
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
        if (multiplayerSession?.role === "guest") {
          sendGuestAction({ action: "destroy", instanceId: piece.instanceId });
          return;
        }
        if (!destroyOpponentHandUnit(game, piece.instanceId)) return;
        selectedCardId = null;
        handRevealed = false;
        selectionMessage = "";
        persistOrBroadcast();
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
  elements.revealHand.disabled = awaitingHostAction || !isViewersTurn;
  elements.revealHand.textContent = "Mutasd a körömet";
  elements.handHint.textContent = "";

  if (finished) {
    elements.handHint.textContent = "A játszma véget ért.";
    return;
  }

  if (!handRevealed) {
    elements.handHint.textContent =
      multiplayerSession
        ? "A te köröd van. Fedd fel a kezed, majd válassz egy akciót."
        : "Add át az eszközt a " + player.shortName + " oldal játékosának, majd fedd fel a kezét.";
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
  const isViewersTurn = !multiplayerSession || game.activePlayerId === localPlayerId;
  elements.turnLabel.textContent = "LÉPÉS " + game.turnNumber;
  elements.turnTitle.textContent =
    game.status === "finished"
      ? game.players[game.winnerId].shortName + " nyert"
      : game.pendingChoice
        ? "Kémfutár: célpontválasztás"
        : activePlayer.name + " következik";
  let turnDescription;
  if (game.status === "finished") {
    turnDescription = game.winReason === "headquarters"
      ? "Az ellenfél főhadiszállása elesett."
      : game.winReason === "medals"
        ? "Összegyűlt a pálya kitüntetéscélja."
        : "A kitüntetések alapján dőlt el a játék.";
  } else if (multiplayerStatus) {
    turnDescription = multiplayerStatus;
  } else if (multiplayerSession && !isViewersTurn) {
    turnDescription = "Várakozás " + activePlayer.name + " lépésére.";
  } else if (game.pendingChoice) {
    turnDescription = "Válassz egy lapot az ellenfél kezéből, mielőtt a kör továbbadódik.";
  } else if (handRevealed) {
    turnDescription = "Válassz: húzz két egységet, vagy helyezz le egyet.";
  } else if (multiplayerSession) {
    turnDescription = "A te köröd következik. Mutasd a kezed, majd válassz egy akciót.";
  } else {
    turnDescription = "Add át az eszközt a következő játékosnak.";
  }
  elements.turnDescription.textContent = turnDescription;
  elements.drawAction.disabled =
    game.status !== "playing" ||
    !handRevealed ||
    !isViewersTurn ||
    awaitingHostAction ||
    !canDraw(game, game.activePlayerId);
}

function renderVictory() {
  const finished = game.status === "finished";
  elements.victoryBanner.hidden = !finished;
  elements.victoryNewGame.disabled = multiplayerSession?.role === "guest";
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
  elements.newGame.disabled = multiplayerSession?.role === "guest";
  elements.mapSelect.disabled = Boolean(multiplayerSession);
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

function setPlayerName(player, name) {
  player.name = name;
  player.shortName = name;
}

function setBoardEffect(effect) {
  window.clearTimeout(boardEffectTimer);
  boardEffect = effect;
  if (!effect) return;
  boardEffectTimer = window.setTimeout(() => {
    boardEffect = null;
    render();
  }, 2600);
}

function resolvePlacement(cardInstanceId, nodeId) {
  const map = getMap(game);
  const targetNode = map.nodes.find((node) => node.id === nodeId);
  const playerId = game.activePlayerId;
  const medalsBefore = game.players[playerId].medals;
  const remainingBefore = { ...game.remainingMedals };
  const previousPiece = getTopPiece(game, nodeId);
  const previousOwner = getController(game, nodeId);
  if (!placeAction(game, cardInstanceId, nodeId)) return false;

  selectedCardId = null;
  handRevealed = false;
  awaitingHostAction = false;
  selectionMessage = "";
  const regionIds = Object.entries(remainingBefore)
    .filter(([regionId, medals]) => medals > 0 && game.remainingMedals[regionId] === 0)
    .map(([regionId]) => regionId);
  setBoardEffect({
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
  });
  return true;
}

function broadcastRoomState(type = "state") {
  if (multiplayerSession?.role !== "host" || !multiplayerSession.connection?.open) return;
  multiplayerSession.connection.send({
    type,
    playerId: 1,
    game: gameViewForPlayer(game, 1),
    effect: boardEffect,
  });
}

function persistOrBroadcast() {
  if (multiplayerSession?.role === "host") broadcastRoomState();
  else if (!multiplayerSession) saveGame();
}

function sendGuestAction(action) {
  if (
    multiplayerSession?.role !== "guest" ||
    !multiplayerSession.connection?.open ||
    game.activePlayerId !== localPlayerId
  ) {
    selectionMessage = "A kapcsolat megszakadt. Csatlakozz újra a szobakóddal.";
    render();
    return false;
  }

  multiplayerSession.connection.send({
    type: "action",
    playerId: localPlayerId,
    ...action,
  });
  awaitingHostAction = true;
  handRevealed = false;
  selectedCardId = null;
  selectionMessage = "";
  render();
  return true;
}

function applyGuestAction(message) {
  if (
    message.playerId !== 1 ||
    game.activePlayerId !== 1 ||
    game.status !== "playing"
  ) {
    broadcastRoomState();
    return;
  }

  let actionApplied = false;
  if (message.action === "draw") {
    actionApplied = drawAction(game);
    setBoardEffect(null);
  } else if (message.action === "place") {
    actionApplied = resolvePlacement(message.cardInstanceId, message.nodeId);
  } else if (message.action === "destroy") {
    actionApplied = destroyOpponentHandUnit(game, message.instanceId);
    if (actionApplied) setBoardEffect(null);
  }

  if (!actionApplied) {
    broadcastRoomState();
    return;
  }

  multiplayerStatus = "";
  render();
  broadcastRoomState();
}

function sendWelcome(connection) {
  connection.send({
    type: "welcome",
    playerId: 1,
    game: gameViewForPlayer(game, 1),
    effect: boardEffect,
  });
}

function handleHostConnection(connection) {
  if (multiplayerSession?.connection?.open) {
    connection.on("open", () => {
      connection.send({ type: "room-full" });
      connection.close();
    });
    return;
  }

  multiplayerSession.connection = connection;
  connection.on("data", (message) => {
    if (message?.type === "join") {
      const guestName = normalizePlayerName(message.name);
      if (!guestName) {
        connection.send({ type: "error", message: "A belépéshez adj meg egy játékosnevet." });
        return;
      }

      if (!multiplayerSession.started) {
        game = createGame(lobbyElements.mapSelect.value, 0);
        setPlayerName(game.players[0], multiplayerSession.hostName);
        multiplayerSession.started = true;
      elements.mapSelect.value = game.mapId;
      }
      setPlayerName(game.players[1], guestName);
      multiplayerSession.guestName = guestName;
      multiplayerStatus = "";
      awaitingHostAction = false;
      localPlayerId = 0;
      lobbyElements.overlay.hidden = true;
      showRoomBadge("Online");
      render();
      sendWelcome(connection);
      return;
    }

    if (message?.type === "action") applyGuestAction(message);
  });

  connection.on("close", () => {
    if (multiplayerSession?.connection !== connection) return;
    multiplayerSession.connection = null;
    multiplayerStatus = "A másik játékos kapcsolata megszakadt; a szobakóddal újra csatlakozhat.";
    lobbyElements.roomBadgeStatus.textContent = "Várakozás";
    render();
  });
  connection.on("error", () => {
    multiplayerStatus = "Hiba történt a másik játékos kapcsolatában.";
    render();
  });
}

function handleGuestMessage(message) {
  if (message?.type === "room-full") {
    lobbyElements.overlay.hidden = false;
    lobbyElements.roomPanel.hidden = true;
    setLobbyStatus("Ez a szoba már tele van.", "error");
    leaveMultiplayerRoom(false);
    return;
  }
  if (message?.type === "error") {
    setLobbyStatus(message.message || "Nem sikerült csatlakozni a szobához.", "error");
    return;
  }
  if (message?.type !== "welcome" && message?.type !== "state") return;

  if (message.type === "welcome") {
    multiplayerSession.started = true;
    localPlayerId = message.playerId;
    lobbyElements.overlay.hidden = true;
    showRoomBadge("Online");
  }
  game = message.game;
  elements.mapSelect.value = game.mapId;
  awaitingHostAction = false;
  selectedCardId = null;
  handRevealed = false;
  selectionMessage = "";
  multiplayerStatus = "";
  setBoardEffect(message.effect || null);
  render();
}

function setLobbyStatus(message, state = "info") {
  lobbyElements.status.textContent = message;
  lobbyElements.status.dataset.state = state;
}

function setRoomButtonsDisabled(disabled) {
  lobbyElements.createRoom.disabled = disabled;
  lobbyElements.joinRoom.disabled = disabled;
  lobbyElements.localPlay.disabled = disabled;
}

function createLobby() {
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL("./multiplayer.css", import.meta.url).href;
  document.head.append(stylesheet);

  const overlay = document.createElement("section");
  overlay.className = "multiplayer-lobby";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "lobby-title");
  overlay.innerHTML = `
    <div class="multiplayer-lobby__card">
      <p class="multiplayer-lobby__eyebrow">HATÁRVIDÉK · TÖBBJÁTÉKOS</p>
      <h2 class="multiplayer-lobby__title" id="lobby-title">Hívd ki a másik oldalt</h2>
      <p class="multiplayer-lobby__intro">Adj meg egy játékosnevet, majd hozz létre egy szobát, vagy csatlakozz egy kóddal.</p>
      <div class="multiplayer-lobby__fields">
        <label for="lobby-player-name">Játékosnév
          <input id="lobby-player-name" maxlength="20" autocomplete="nickname" placeholder="A neved" required>
        </label>
        <label for="lobby-map-select">Pálya
          <select id="lobby-map-select"></select>
        </label>
      </div>
      <div id="lobby-options">
        <div class="multiplayer-lobby__actions">
          <button class="multiplayer-lobby__button" id="lobby-create-room" type="button">Szoba létrehozása</button>
          <button class="multiplayer-lobby__button multiplayer-lobby__button--quiet" id="lobby-local-play" type="button">Helyi játék folytatása</button>
        </div>
        <form class="multiplayer-lobby__join" id="lobby-join-form">
          <label for="lobby-room-code">Szobakód
            <input id="lobby-room-code" maxlength="8" autocomplete="one-time-code" placeholder="8 karakter" inputmode="text">
          </label>
          <button class="multiplayer-lobby__button" id="lobby-join-room" type="submit">Belépés</button>
        </form>
      </div>
      <p class="multiplayer-lobby__status" id="lobby-status" role="status" aria-live="polite"></p>
      <div class="multiplayer-lobby__room" id="lobby-room-panel" hidden>
        <p class="multiplayer-lobby__eyebrow">SZOBAKÓD</p>
        <output class="multiplayer-lobby__room-code" id="lobby-room-code-output"></output>
        <div class="multiplayer-lobby__room-actions">
          <button class="multiplayer-lobby__button" id="lobby-copy-invite" type="button">Meghívó másolása</button>
          <button class="multiplayer-lobby__button multiplayer-lobby__button--quiet" id="lobby-cancel-room" type="button">Mégse</button>
        </div>
        <p class="multiplayer-lobby__room-note">A szobagazda maradjon ezen az oldalon. A másik játékos a kóddal vagy a meghívóhivatkozással tud belépni.</p>
      </div>
    </div>`;
  document.body.append(overlay);

  const roomBadge = document.createElement("div");
  roomBadge.className = "multiplayer-room-badge";
  roomBadge.hidden = true;
  roomBadge.innerHTML = `
    <span><strong id="room-badge-code"></strong><span id="room-badge-status">Online</span></span>
    <button class="multiplayer-room-badge__leave" id="room-leave" type="button">Kilépés</button>`;
  document.querySelector(".header-controls").append(roomBadge);

  lobbyElements.overlay = overlay;
  lobbyElements.name = overlay.querySelector("#lobby-player-name");
  lobbyElements.mapSelect = overlay.querySelector("#lobby-map-select");
  lobbyElements.roomCode = overlay.querySelector("#lobby-room-code");
  lobbyElements.roomCodeOutput = overlay.querySelector("#lobby-room-code-output");
  lobbyElements.status = overlay.querySelector("#lobby-status");
  lobbyElements.options = overlay.querySelector("#lobby-options");
  lobbyElements.roomPanel = overlay.querySelector("#lobby-room-panel");
  lobbyElements.createRoom = overlay.querySelector("#lobby-create-room");
  lobbyElements.joinRoom = overlay.querySelector("#lobby-join-room");
  lobbyElements.joinForm = overlay.querySelector("#lobby-join-form");
  lobbyElements.localPlay = overlay.querySelector("#lobby-local-play");
  lobbyElements.copyInvite = overlay.querySelector("#lobby-copy-invite");
  lobbyElements.cancelRoom = overlay.querySelector("#lobby-cancel-room");
  lobbyElements.roomBadge = roomBadge;
  lobbyElements.roomBadgeCode = roomBadge.querySelector("#room-badge-code");
  lobbyElements.roomBadgeStatus = roomBadge.querySelector("#room-badge-status");
  lobbyElements.leaveRoom = roomBadge.querySelector("#room-leave");

  for (const map of MAPS) {
    const option = document.createElement("option");
    option.value = map.id;
    option.textContent = map.name;
    lobbyElements.mapSelect.append(option);
  }
  lobbyElements.mapSelect.value = game.mapId;
  try {
    lobbyElements.name.value = localStorage.getItem(PLAYER_NAME_KEY) || "";
  } catch {
    lobbyElements.name.value = "";
  }
  const requestedRoom = normalizeRoomCode(new URLSearchParams(location.search).get("room"));
  if (requestedRoom) {
    lobbyElements.roomCode.value = requestedRoom;
    setLobbyStatus("Meghívót kaptál. Add meg a neved, majd csatlakozz.");
  }

  lobbyElements.createRoom.addEventListener("click", createRoom);
  lobbyElements.joinForm.addEventListener("submit", (event) => {
    event.preventDefault();
    joinRoom();
  });
  lobbyElements.localPlay.addEventListener("click", () => {
    lobbyElements.overlay.hidden = true;
    handRevealed = false;
    selectedCardId = null;
    multiplayerStatus = "";
    render();
  });
  lobbyElements.roomCode.addEventListener("input", () => {
    lobbyElements.roomCode.value = normalizeRoomCode(lobbyElements.roomCode.value);
  });
  lobbyElements.copyInvite.addEventListener("click", copyRoomInvite);
  lobbyElements.cancelRoom.addEventListener("click", () => leaveMultiplayerRoom(true));
  lobbyElements.leaveRoom.addEventListener("click", () => leaveMultiplayerRoom(true));
}

async function waitForPeerOpen(peer) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => finish({ type: "timeout" }), 15000);
    const finish = (result) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    peer.on("open", () => finish({ type: "open" }));
    peer.on("error", (error) => {
      if (error.type === "unavailable-id") finish({ type: "collision" });
      else finish({ type: "error", error });
    });
  });
}

function showRoomBadge(status) {
  lobbyElements.roomBadgeCode.textContent = multiplayerSession.roomCode;
  lobbyElements.roomBadgeStatus.textContent = status;
  lobbyElements.roomBadge.hidden = false;
}

function handleRoomPeerError(error) {
  const message = error?.type === "network" || error?.type === "server-error"
    ? "Nem érhető el a PeerJS jelzőszolgáltatás. Ellenőrizd az internetkapcsolatot."
    : "A szobakapcsolat megszakadt. Próbálkozz újra a szobakóddal.";
  if (multiplayerSession?.role === "guest" && !multiplayerSession.started) {
    failGuestAttempt(message);
    return;
  }
  multiplayerStatus = message;
  setLobbyStatus(message, "error");
  render();
}

function failGuestAttempt(message) {
  const session = multiplayerSession;
  multiplayerSession = null;
  localPlayerId = null;
  awaitingHostAction = false;
  if (session?.connection && !session.connection.closed) session.connection.close();
  if (session?.peer && !session.peer.destroyed) session.peer.destroy();
  lobbyElements.roomBadge.hidden = true;
  setRoomButtonsDisabled(false);
  setLobbyStatus(message, "error");
  render();
}

async function createRoom() {
  const hostName = normalizePlayerName(lobbyElements.name.value);
  if (!hostName) {
    setLobbyStatus("A szoba létrehozásához adj meg egy játékosnevet.", "error");
    lobbyElements.name.focus();
    return;
  }

  setRoomButtonsDisabled(true);
  setLobbyStatus("Szoba létrehozása…");
  try {
    localStorage.setItem(PLAYER_NAME_KEY, hostName);
  } catch {
    // The room can still be created if browser storage is unavailable.
  }

  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const roomCode = createRoomCode();
      const peer = await createPeer(roomCode);
      const result = await waitForPeerOpen(peer);
      if (result.type === "collision") {
        peer.destroy();
        continue;
      }
      if (result.type !== "open") {
        peer.destroy();
        throw result.error || new Error("A szobakód nem érhető el.");
      }

      multiplayerSession = {
        role: "host",
        peer,
        connection: null,
        roomCode,
        hostName,
        guestName: "",
        started: false,
      };
      localPlayerId = 0;
      peer.on("connection", handleHostConnection);
      peer.on("error", handleRoomPeerError);
      lobbyElements.options.hidden = true;
      lobbyElements.roomPanel.hidden = false;
      lobbyElements.roomCodeOutput.textContent = roomCode;
      setLobbyStatus("A szoba készen áll. Várunk a másik játékosra.");
      return;
    }
    throw new Error("Nem sikerült szabad szobakódot találni. Próbáld újra.");
  } catch (error) {
    setLobbyStatus(
      error?.message?.includes("Failed to fetch")
        ? "Nem érhető el a PeerJS jelzőszolgáltatás. Ellenőrizd az internetkapcsolatot."
        : error?.message || "Nem sikerült létrehozni a szobát.",
      "error",
    );
    setRoomButtonsDisabled(false);
  }
}

async function joinRoom() {
  const roomCode = normalizeRoomCode(lobbyElements.roomCode.value);
  const playerName = normalizePlayerName(lobbyElements.name.value);
  lobbyElements.roomCode.value = roomCode;
  if (!playerName) {
    setLobbyStatus("A belépéshez adj meg egy játékosnevet.", "error");
    lobbyElements.name.focus();
    return;
  }
  if (roomCode.length !== 8) {
    setLobbyStatus("A szobakód 8 karakterből áll.", "error");
    lobbyElements.roomCode.focus();
    return;
  }

  setRoomButtonsDisabled(true);
  setLobbyStatus("Csatlakozás a szobához…");
  try {
    localStorage.setItem(PLAYER_NAME_KEY, playerName);
  } catch {
    // The room can still be joined if browser storage is unavailable.
  }

  try {
    const peer = await createPeer();
    multiplayerSession = {
      role: "guest",
      peer,
      connection: null,
      roomCode,
      playerName,
      started: false,
    };
    peer.on("open", () => {
      const connection = peer.connect(roomCode, {
        reliable: true,
        metadata: { name: playerName },
      });
      multiplayerSession.connection = connection;
      const connectionTimer = window.setTimeout(() => {
        if (connection.open || multiplayerSession?.connection !== connection) return;
        failGuestAttempt("15 másodpercen belül nem jött létre a kapcsolat. Ellenőrizd a szobakódot és a hálózatot.");
      }, 15000);
      connection.on("open", () => {
        window.clearTimeout(connectionTimer);
        connection.send({ type: "join", name: playerName });
      });
      connection.on("data", handleGuestMessage);
      connection.on("close", () => {
        window.clearTimeout(connectionTimer);
        if (multiplayerSession?.role !== "guest") return;
        if (!multiplayerSession.started) {
          failGuestAttempt("A kapcsolat bezárult, a szoba nem válaszolt.");
        } else {
          multiplayerStatus = "Megszakadt a kapcsolat. Frissítsd az oldalt az újracsatlakozáshoz.";
          lobbyElements.roomBadgeStatus.textContent = "Kapcsolat nélkül";
          awaitingHostAction = false;
          render();
        }
      });
      connection.on("error", (error) => {
        window.clearTimeout(connectionTimer);
        failGuestAttempt(
          error?.type === "peer-unavailable"
            ? "Nem találom ezt a szobát. Ellenőrizd a kódot, és kérj új meghívót."
            : "Nem sikerült kapcsolódni a szobához.",
        );
      });
    });
    peer.on("error", handleRoomPeerError);
  } catch {
    multiplayerSession = null;
    setLobbyStatus("Nem sikerült betölteni a többjátékos kapcsolatot. Ellenőrizd az internetkapcsolatot.", "error");
    setRoomButtonsDisabled(false);
  }
}

async function copyRoomInvite() {
  const invite = new URL(location.href);
  invite.searchParams.set("room", multiplayerSession.roomCode);
  try {
    await navigator.clipboard.writeText(invite.href);
    setLobbyStatus("A meghívóhivatkozás a vágólapra került.");
  } catch {
    setLobbyStatus("Másold át a szobakódot a másik játékosnak: " + multiplayerSession.roomCode);
  }
}

function leaveMultiplayerRoom(showLobby = true) {
  const session = multiplayerSession;
  multiplayerSession = null;
  localPlayerId = null;
  awaitingHostAction = false;
  multiplayerStatus = "";
  selectedCardId = null;
  handRevealed = false;
  if (session?.connection && !session.connection.closed) session.connection.close();
  if (session?.peer && !session.peer.destroyed) session.peer.destroy();
  lobbyElements.roomBadge.hidden = true;
  lobbyElements.roomPanel.hidden = true;
  lobbyElements.options.hidden = false;
  setRoomButtonsDisabled(false);
  if (showLobby) lobbyElements.overlay.hidden = false;
  game = loadSavedGame();
  elements.mapSelect.value = game.mapId;
  render();
}

function handleNodeClick(nodeId) {
  if (
    game.status !== "playing" ||
    !handRevealed ||
    awaitingHostAction ||
    (multiplayerSession && game.activePlayerId !== localPlayerId)
  ) return;
  if (!selectedCardId) {
    selectionMessage = "Előbb válassz egy egységet a kezedből.";
    render();
    return;
  }

  if (multiplayerSession?.role === "guest") {
    sendGuestAction({ action: "place", cardInstanceId: selectedCardId, nodeId });
    return;
  }

  if (!resolvePlacement(selectedCardId, nodeId)) {
    selectionMessage = "Ez a mező most nem érvényes célpont.";
    render();
    return;
  }
  persistOrBroadcast();
  render();
}

function startNewGame() {
  if (multiplayerSession?.role === "guest") return;
  window.clearTimeout(boardEffectTimer);
  boardEffect = null;
  awaitingHostAction = false;
  multiplayerStatus = "";
  game = createGame(elements.mapSelect.value);
  if (multiplayerSession?.role === "host") {
    setPlayerName(game.players[0], multiplayerSession.hostName);
    setPlayerName(game.players[1], multiplayerSession.guestName || "Vendég");
  }
  selectedCardId = null;
  handRevealed = false;
  selectionMessage = "";
  persistOrBroadcast();
  render();
}

for (const map of MAPS) {
  const option = document.createElement("option");
  option.value = map.id;
  option.textContent = map.name;
  elements.mapSelect.append(option);
}
elements.mapSelect.value = game.mapId;
createLobby();
elements.newGame.addEventListener("click", startNewGame);
elements.victoryNewGame.addEventListener("click", startNewGame);
elements.revealHand.addEventListener("click", () => {
  if (
    awaitingHostAction ||
    (multiplayerSession && game.activePlayerId !== localPlayerId)
  ) return;
  handRevealed = true;
  selectionMessage = "Válassz egységet, vagy húzz kettőt.";
  render();
});
elements.drawAction.addEventListener("click", () => {
  if (
    !handRevealed ||
    awaitingHostAction ||
    (multiplayerSession && game.activePlayerId !== localPlayerId)
  ) return;
  if (multiplayerSession?.role === "guest") {
    sendGuestAction({ action: "draw" });
    return;
  }
  if (!drawAction(game)) return;
  selectedCardId = null;
  handRevealed = false;
  selectionMessage = "";
  setBoardEffect(null);
  persistOrBroadcast();
  render();
});

saveGame();
render();
