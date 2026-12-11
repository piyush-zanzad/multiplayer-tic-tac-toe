const wsHost = window.location.hostname || 'localhost';
const ws = new WebSocket(`ws://${wsHost}:8080`);

let mySymbol = null;
let boardState = Array(9).fill(null);
let previousBoard = Array(9).fill(null);
let currentTurn = 'X';
let gameFinished = false;
let scores = { you: 0, draw: 0, opp: 0 };

const menu = document.querySelector('.menu');
const gameDiv = document.querySelector('.game');
const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');
const statusTextEl = document.getElementById('status-text');
const ctrlDiv = document.querySelector('.controls');
const replayBtn = document.getElementById('replay');
const exitBtn = document.getElementById('exit');
const leaveEarlyBtn = document.getElementById('leave-early');

const chipYouEl = document.getElementById('chip-you');
const chipOppEl = document.getElementById('chip-opp');
const mySymbolEl = document.getElementById('my-symbol');
const oppSymbolEl = document.getElementById('opp-symbol');

const scoreYouEl = document.getElementById('score-you');
const scoreDrawEl = document.getElementById('score-draw');
const scoreOppEl = document.getElementById('score-opp');

const joinRandomBtn = document.getElementById('join-random');
const createRoomBtn = document.getElementById('create-room');
const joinRoomBtn = document.getElementById('join-room');
const roomDiv = document.getElementById('room-div');
const roomCodeInput = document.getElementById('room-code');
const roomSubmitBtn = document.getElementById('room-submit');
const createdDiv = document.getElementById('created-div');
const createdCodeEl = document.getElementById('created-code');
const copyCodeBtn = document.getElementById('copy-code');
const menuStatusEl = document.getElementById('menu-status');

const connectionPillEl = document.getElementById('connection-pill');
const connectionLabelEl = document.getElementById('connection-label');
const themeToggleBtn = document.getElementById('theme-toggle');

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function initTheme() {
  const saved = localStorage.getItem('ttt-theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', theme);
}

themeToggleBtn.onclick = () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('ttt-theme', next);
};

initTheme();

function setConnectionState(state, label) {
  connectionPillEl.setAttribute('data-state', state);
  connectionLabelEl.textContent = label;
}

function setMenuStatus(message, tone = '') {
  menuStatusEl.textContent = message;
  menuStatusEl.className = 'menu-status';
  if (tone) {
    menuStatusEl.classList.add(`menu-status--${tone}`);
  }
}

function setLobbyButtonsDisabled(disabled) {
  joinRandomBtn.disabled = disabled;
  createRoomBtn.disabled = disabled;
  joinRoomBtn.disabled = disabled;
  roomSubmitBtn.disabled = disabled;
}

function setGameStatus(message, tone = '') {
  statusTextEl.textContent = message;
  statusEl.className = 'status';
  if (tone) {
    tone.split(/\s+/).filter(Boolean).forEach((t) => {
      statusEl.classList.add(`status--${t}`);
    });
  }
}

function updatePlayerChips() {
  const oppSymbol = mySymbol === 'X' ? 'O' : 'X';
  mySymbolEl.textContent = mySymbol || '';
  mySymbolEl.className = `chip-mark ${mySymbol === 'X' ? 'chip-mark--x' : 'chip-mark--o'}`;

  oppSymbolEl.textContent = oppSymbol;
  oppSymbolEl.className = `chip-mark ${oppSymbol === 'X' ? 'chip-mark--x' : 'chip-mark--o'}`;

  const isMyTurn = !gameFinished && currentTurn === mySymbol;
  const isOppTurn = !gameFinished && currentTurn !== mySymbol;
  chipYouEl.classList.toggle('is-active', isMyTurn);
  chipOppEl.classList.toggle('is-active', isOppTurn);
}

function renderScoreboard() {
  scoreYouEl.textContent = String(scores.you);
  scoreDrawEl.textContent = String(scores.draw);
  scoreOppEl.textContent = String(scores.opp);
}

function sendMessage(payload) {
  if (ws.readyState !== WebSocket.OPEN) {
    setMenuStatus('Not connected to server. Please wait or refresh.', 'error');
    return false;
  }
  ws.send(JSON.stringify(payload));
  return true;
}

function getWinningResult(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  return null;
}

function createMarkSvg(symbol, isGhost = false, isAnimated = false) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('cell-svg');
  if (isGhost) {
    svg.classList.add('cell-ghost');
  }

  if (symbol === 'X') {
    const line1 = document.createElementNS(svgNS, 'path');
    line1.setAttribute('d', 'M7 7L25 25');
    line1.setAttribute('stroke', 'currentColor');

    const line2 = document.createElementNS(svgNS, 'path');
    line2.setAttribute('d', 'M25 7L7 25');
    line2.setAttribute('stroke', 'currentColor');

    if (isAnimated) {
      line1.style.strokeDasharray = '100';
      line2.style.strokeDasharray = '100';
    }
    svg.append(line1, line2);
  } else {
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', '16');
    circle.setAttribute('cy', '16');
    circle.setAttribute('r', '9.5');
    circle.setAttribute('stroke', 'currentColor');

    if (isAnimated) {
      circle.style.strokeDasharray = '100';
    }
    svg.appendChild(circle);
  }

  return svg;
}

function updateTurnStatus() {
  if (!mySymbol) return;
  if (currentTurn === mySymbol) {
    setGameStatus('Your turn', currentTurn === 'O' ? 'turn turn-o' : 'turn');
  } else {
    setGameStatus("Opponent's turn");
  }
  updatePlayerChips();
}

function submitRoomCode() {
  const code = roomCodeInput.value.trim();
  if (!code) {
    setMenuStatus('Please enter a room code.', 'error');
    roomCodeInput.focus();
    return;
  }
  setMenuStatus('Joining room...', 'info');
  sendMessage({ type: 'join_custom', code });
}

setLobbyButtonsDisabled(true);
setConnectionState('connecting', 'Connecting');
setMenuStatus('Connecting to server...', 'info');

ws.onopen = () => {
  setLobbyButtonsDisabled(false);
  setConnectionState('connected', 'Online');
  setMenuStatus('');
};

ws.onerror = () => {
  setLobbyButtonsDisabled(true);
  setConnectionState('disconnected', 'Offline');
  setMenuStatus('Unable to reach server. Make sure the server is running.', 'error');
};

ws.onclose = () => {
  setLobbyButtonsDisabled(true);
  setConnectionState('disconnected', 'Disconnected');
  setMenuStatus('Disconnected from server. Refresh the page to reconnect.', 'error');
  if (!gameDiv.classList.contains('hidden')) {
    gameFinished = true;
    setGameStatus('Connection lost', 'lose');
    updatePlayerChips();
    renderBoard();
  }
};

joinRandomBtn.onclick = () => {
  createdDiv.classList.add('hidden');
  roomDiv.classList.add('hidden');
  setMenuStatus('Looking for an opponent...', 'info');
  sendMessage({ type: 'join_random' });
};

createRoomBtn.onclick = () => {
  roomDiv.classList.add('hidden');
  setMenuStatus('Creating custom room...', 'info');
  sendMessage({ type: 'create_custom' });
};

joinRoomBtn.onclick = () => {
  createdDiv.classList.add('hidden');
  roomDiv.classList.remove('hidden');
  setMenuStatus('');
  roomCodeInput.focus();
};

roomSubmitBtn.onclick = submitRoomCode;
roomCodeInput.onkeydown = (ev) => {
  if (ev.key === 'Enter') submitRoomCode();
};

copyCodeBtn.onclick = async () => {
  const code = createdCodeEl.textContent.trim();
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    copyCodeBtn.textContent = 'Copied';
    setTimeout(() => {
      copyCodeBtn.textContent = 'Copy';
    }, 1500);
  } catch {
    setMenuStatus('Copy failed. Please select and copy the code manually.', 'error');
  }
};

ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  switch (msg.type) {
    case 'created':
      createdCodeEl.textContent = msg.code;
      createdDiv.classList.remove('hidden');
      roomDiv.classList.add('hidden');
      setMenuStatus('Share this code with your friend to start.', 'info');
      break;

    case 'start':
      mySymbol = msg.symbol || (msg.replay ? mySymbol : null);
      boardState = msg.board;
      previousBoard = Array(9).fill(null);
      currentTurn = 'X';
      gameFinished = false;
      showGame();
      break;

    case 'update': {
      const nextBoard = msg.board;
      gameFinished = Boolean(msg.finished);
      currentTurn = msg.turn;
      boardState = nextBoard;

      const winResult = gameFinished ? getWinningResult(boardState) : null;
      if (gameFinished) {
        if (winResult) {
          const didWin = winResult.winner === mySymbol;
          setGameStatus(didWin ? 'You won!' : 'You lost', didWin ? 'win' : 'lose');
          if (didWin) scores.you += 1;
          else scores.opp += 1;
        } else {
          setGameStatus("It's a draw", 'draw');
          scores.draw += 1;
        }
        renderScoreboard();
        updatePlayerChips();
        replayBtn.disabled = false;
        replayBtn.textContent = 'Play Again';
        ctrlDiv.classList.remove('hidden');
      } else {
        updateTurnStatus();
      }

      renderBoard(winResult);
      previousBoard = [...nextBoard];
      break;
    }

    case 'exit':
      showMenu('Match ended. Returned to lobby.', 'info');
      break;

    case 'error':
      setMenuStatus(msg.message, 'error');
      break;
  }
};

function showMenu(notice = '', tone = '') {
  mySymbol = null;
  boardState = Array(9).fill(null);
  previousBoard = Array(9).fill(null);
  currentTurn = 'X';
  gameFinished = false;
  scores = { you: 0, draw: 0, opp: 0 };

  gameDiv.classList.add('hidden');
  ctrlDiv.classList.add('hidden');
  menu.classList.remove('hidden');
  createdDiv.classList.add('hidden');
  roomDiv.classList.add('hidden');
  roomCodeInput.value = '';
  replayBtn.disabled = false;
  replayBtn.textContent = 'Play Again';
  setMenuStatus(notice, tone);
}

function showGame() {
  menu.classList.add('hidden');
  gameDiv.classList.remove('hidden');
  ctrlDiv.classList.add('hidden');
  replayBtn.disabled = false;
  replayBtn.textContent = 'Play Again';

  renderScoreboard();
  updateTurnStatus();
  renderBoard(null);
}

function renderBoard(winResult = null) {
  const fragment = document.createDocumentFragment();
  const canPlay = !gameFinished && currentTurn === mySymbol && ws.readyState === WebSocket.OPEN;
  const winSet = winResult ? new Set(winResult.line) : null;

  boardState.forEach((value, i) => {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';

    if (value === 'X') cell.classList.add('cell--x');
    if (value === 'O') cell.classList.add('cell--o');

    const isNewlyPlaced = Boolean(value) && previousBoard[i] !== value;
    if (isNewlyPlaced) {
      cell.classList.add('cell--placed');
    }

    if (winSet) {
      if (winSet.has(i)) {
        cell.classList.add('cell--win');
      } else if (value) {
        cell.classList.add('cell--dimmed');
      }
    }

    const row = Math.floor(i / 3) + 1;
    const col = (i % 3) + 1;
    cell.setAttribute('aria-label', `Row ${row}, Column ${col}, ${value || 'empty'}`);
    cell.disabled = Boolean(value) || !canPlay;

    if (value) {
      cell.appendChild(createMarkSvg(value, false, isNewlyPlaced));
    } else if (canPlay && mySymbol) {
      cell.classList.add(mySymbol === 'X' ? 'cell--x' : 'cell--o');
      cell.appendChild(createMarkSvg(mySymbol, true, false));
    }

    cell.onclick = () => {
      if (!cell.disabled) {
        sendMessage({ type: 'move', idx: i });
      }
    };

    fragment.appendChild(cell);
  });

  boardEl.replaceChildren(fragment);
}

replayBtn.onclick = () => {
  if (sendMessage({ type: 'replay' })) {
    replayBtn.disabled = true;
    replayBtn.textContent = 'Waiting...';
    setGameStatus('Waiting for opponent...');
  }
};

function leaveMatch() {
  sendMessage({ type: 'exit' });
}

exitBtn.onclick = leaveMatch;
leaveEarlyBtn.onclick = leaveMatch;
