import { MAP_BY_ID, MAPS, PLAYERS, UNIT_BY_ID, UNITS } from "./game-data.js";

export const HAND_LIMIT = 8;
const COPIES_PER_UNIT = 3;
const REMOVED_AT_SETUP = 4;

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
  return items;
}

function makePlayer(playerId) {
  const profile = PLAYERS[playerId];
  const pieces = [];
  let serial = 1;
  for (const unit of UNITS) {
    for (let copy = 0; copy < COPIES_PER_UNIT; copy += 1) {
      pieces.push({
        instanceId: playerId + "-" + serial,
        typeId: unit.id,
        owner: playerId,
      });
      serial += 1;
    }
  }

  const deck = shuffle(pieces);
  deck.splice(0, REMOVED_AT_SETUP);
  return {
    id: playerId,
    name: profile.name,
    shortName: profile.shortName,
    marker: profile.marker,
    color: profile.color,
    medals: 0,
    hand: [],
    deck,
  };
}

function drawFromSupply(player, count) {
  let drawn = 0;
  while (drawn < count && player.deck.length > 0 && player.hand.length < HAND_LIMIT) {
    player.hand.push(player.deck.pop());
    drawn += 1;
  }
  return drawn;
}

function addLog(state, message) {
  state.history.unshift(message);
  state.history = state.history.slice(0, 7);
}

export function createGame(mapId = MAPS[0].id, startingPlayerId = Math.floor(Math.random() * 2)) {
  const map = MAP_BY_ID[mapId] || MAPS[0];
  const players = [makePlayer(0), makePlayer(1)];
  const otherPlayerId = 1 - startingPlayerId;
  drawFromSupply(players[startingPlayerId], 3);
  drawFromSupply(players[otherPlayerId], 4);

  const game = {
    version: 1,
    mapId: map.id,
    players,
    board: Object.fromEntries(map.nodes.map((node) => [node.id, []])),
    remainingMedals: Object.fromEntries(map.regions.map((region) => [region.id, region.medals])),
    activePlayerId: startingPlayerId,
    turnNumber: 1,
    status: "playing",
    winnerId: null,
    winReason: null,
    pendingChoice: null,
    graveyard: [],
    history: [],
  };
  addLog(game, players[startingPlayerId].name + " kezdi a játékot.");
  return game;
}

export function getMap(game) {
  return MAP_BY_ID[game.mapId] || MAPS[0];
}

export function getUnit(card) {
  return UNIT_BY_ID[card.typeId];
}

export function getTopPiece(game, nodeId) {
  const stack = game.board[nodeId] || [];
  return stack.length ? stack[stack.length - 1] : null;
}

export function getController(game, nodeId) {
  return getTopPiece(game, nodeId)?.owner ?? null;
}

function makeAdjacency(map) {
  const adjacency = Object.fromEntries(map.nodes.map((node) => [node.id, []]));
  for (const [first, second] of map.edges) {
    adjacency[first].push(second);
    adjacency[second].push(first);
  }
  return adjacency;
}

function reachableFromOwnHeadquarters(game, playerId) {
  const map = getMap(game);
  const adjacency = makeAdjacency(map);
  const queue = map.nodes
    .filter((node) => node.type === "headquarters" && node.homeOf === playerId)
    .map((node) => node.id);
  const reachable = new Set(queue);

  for (let index = 0; index < queue.length; index += 1) {
    const currentId = queue[index];
    for (const nextId of adjacency[currentId]) {
      const nextNode = map.nodes.find((node) => node.id === nextId);
      if (
        nextNode?.type === "base" &&
        getController(game, nextId) === playerId &&
        !reachable.has(nextId)
      ) {
        reachable.add(nextId);
        queue.push(nextId);
      }
    }
  }
  return { adjacency, reachable };
}

function pieceCanOccupy(game, playerId, card, node) {
  const unit = getUnit(card);
  const isJoker = unit.ability?.type === "joker";
  if (node.type === "headquarters") {
    if (node.homeOf === playerId) return false;
    const currentPiece = getTopPiece(game, node.id);
    return !currentPiece || isJoker || unit.strength > getUnit(currentPiece).strength;
  }

  if (unit.strength < (node.minStrength || 0)) return false;
  if (node.maxStrength && unit.strength > node.maxStrength) return false;

  const controller = getController(game, node.id);
  if (controller === null || controller === playerId) return true;
  const currentPiece = getTopPiece(game, node.id);
  return isJoker || unit.strength > getUnit(currentPiece).strength;
}

export function getLegalPlacements(game, playerId, cardInstanceId) {
  if (game.status !== "playing" || game.pendingChoice) return [];
  const player = game.players[playerId];
  const card = player?.hand.find((piece) => piece.instanceId === cardInstanceId);
  if (!card) return [];

  const map = getMap(game);
  const { adjacency, reachable } = reachableFromOwnHeadquarters(game, playerId);
  const canIgnoreConnection = getUnit(card).ability?.type === "anywhere";
  return map.nodes
    .filter((node) => {
      if (!pieceCanOccupy(game, playerId, card, node)) return false;
      const hasConnection = adjacency[node.id].some((neighborId) => reachable.has(neighborId));
      return (
        (canIgnoreConnection && node.type !== "headquarters") || hasConnection
      );
    })
    .map((node) => node.id);
}

export function canDraw(game, playerId) {
  const player = game.players[playerId];
  return (
    game.status === "playing" &&
    !game.pendingChoice &&
    playerId === game.activePlayerId &&
    player.hand.length < HAND_LIMIT &&
    player.deck.length > 0
  );
}

function hasAnyAction(game, playerId) {
  if (game.players[playerId].hand.length < HAND_LIMIT && game.players[playerId].deck.length > 0) {
    return true;
  }
  return game.players[playerId].hand.some(
    (piece) => getLegalPlacements(game, playerId, piece.instanceId).length > 0,
  );
}

function finishForNoAction(game, stuckPlayerId) {
  const otherPlayerId = 1 - stuckPlayerId;
  const stuckPlayer = game.players[stuckPlayerId];
  const otherPlayer = game.players[otherPlayerId];
  let winnerId;

  if (stuckPlayer.medals === otherPlayer.medals) {
    winnerId = otherPlayerId;
  } else {
    winnerId = stuckPlayer.medals > otherPlayer.medals ? stuckPlayerId : otherPlayerId;
  }

  game.status = "finished";
  game.winnerId = winnerId;
  game.winReason = "no-actions";
  addLog(
    game,
    stuckPlayer.name +
      " nem tud húzni vagy lehelyezni. " +
      game.players[winnerId].name +
      " nyer.",
  );
}

function advanceTurn(game) {
  game.activePlayerId = 1 - game.activePlayerId;
  game.turnNumber += 1;
  if (!hasAnyAction(game, game.activePlayerId)) {
    finishForNoAction(game, game.activePlayerId);
    return;
  }
  addLog(game, "Most " + game.players[game.activePlayerId].name + " következik.");
}

function finishWithWinner(game, winnerId, reason) {
  game.status = "finished";
  game.winnerId = winnerId;
  game.winReason = reason;
  addLog(game, game.players[winnerId].name + " megnyerte a játékot.");
}

export function drawAction(game) {
  if (!canDraw(game, game.activePlayerId)) return false;
  const player = game.players[game.activePlayerId];
  const amount = drawFromSupply(player, 2);
  addLog(game, player.name + " húzott " + amount + " egységet.");
  advanceTurn(game);
  return true;
}

function resolveUnitAbility(game, player, piece) {
  const ability = getUnit(piece).ability;
  if (ability?.type === "drawOne" || ability?.type === "drawTwo") {
    const requested = ability.type === "drawTwo" ? 2 : 1;
    const drawn = drawFromSupply(player, requested);
    if (drawn) {
      addLog(game, player.name + " a " + getUnit(piece).name + " hatásával húzott " + drawn + " egységet.");
    }
  }
}

export function destroyOpponentHandUnit(game, instanceId) {
  const pending = game.pendingChoice;
  if (
    game.status !== "playing" ||
    pending?.type !== "destroyOpponentHandUnit" ||
    pending.playerId !== game.activePlayerId
  ) {
    return false;
  }

  const targetPlayer = game.players[pending.opponentId];
  const targetIndex = targetPlayer.hand.findIndex((piece) => piece.instanceId === instanceId);
  if (targetIndex < 0) return false;

  const [destroyedPiece] = targetPlayer.hand.splice(targetIndex, 1);
  game.graveyard ||= [];
  game.graveyard.unshift({
    piece: destroyedPiece,
    owner: targetPlayer.id,
    destroyedBy: pending.playerId,
    turn: game.turnNumber,
  });
  game.pendingChoice = null;
  addLog(
    game,
    game.players[pending.playerId].name +
      " leleplezte és a temetőbe küldte " +
      targetPlayer.name +
      " " +
      getUnit(destroyedPiece).name +
      " egységét.",
  );
  advanceTurn(game);
  return true;
}

function awardCompletedRegions(game, player) {
  const map = getMap(game);
  let medalsWon = 0;
  for (const region of map.regions) {
    const remaining = game.remainingMedals[region.id] || 0;
    if (
      remaining > 0 &&
      region.boundary.every((nodeId) => getController(game, nodeId) === player.id)
    ) {
      game.remainingMedals[region.id] = 0;
      player.medals += remaining;
      medalsWon += remaining;
    }
  }
  if (medalsWon > 0) {
    addLog(game, player.name + " megszerzett " + medalsWon + " kitüntetést.");
  }
  return medalsWon;
}

export function placeAction(game, cardInstanceId, nodeId) {
  if (game.status !== "playing" || game.pendingChoice) return false;
  const player = game.players[game.activePlayerId];
  const handIndex = player.hand.findIndex((piece) => piece.instanceId === cardInstanceId);
  if (handIndex < 0 || !getLegalPlacements(game, player.id, cardInstanceId).includes(nodeId)) {
    return false;
  }

  const piece = player.hand.splice(handIndex, 1)[0];
  const map = getMap(game);
  const node = map.nodes.find((candidate) => candidate.id === nodeId);
  game.board[nodeId].push(piece);
  addLog(
    game,
    player.name +
      " lehelyezte a " +
      getUnit(piece).name +
      (node.type === "headquarters" ? " egységet az ellenfél főhadiszállására." : "."),
  );

  resolveUnitAbility(game, player, piece);

  if (node.type === "headquarters") {
    finishWithWinner(game, player.id, "headquarters");
    return true;
  }

  awardCompletedRegions(game, player);
  if (player.medals >= map.medalGoal) {
    finishWithWinner(game, player.id, "medals");
    return true;
  }

  if (getUnit(piece).ability?.type === "destroyOpponentHandUnit") {
    const opponentId = 1 - player.id;
    if (game.players[opponentId].hand.length > 0) {
      game.pendingChoice = {
        type: "destroyOpponentHandUnit",
        playerId: player.id,
        opponentId,
        sourcePieceId: piece.instanceId,
      };
      addLog(game, player.name + " Kémfutárával célpontot választ az ellenfél kezéből.");
      return true;
    }
    addLog(game, game.players[opponentId].name + " kezében nincs megsemmisíthető egység.");
  }

  advanceTurn(game);
  return true;
}
