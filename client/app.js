const ws = new WebSocket('ws://localhost:8080');
let mySymbol = null;
let boardState = Array(9).fill(null);
let currentTurn = 'X';
let gameFinished = false;

const menu = document.querySelector('.menu');
const gameDiv = document.querySelector('.game');
const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');
const ctrlDiv = document.querySelector('.controls');
const replayBtn = document.getElementById('replay');
const exitBtn = document.getElementById('exit');
const mySymbolEl = document.getElementById('my-symbol');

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
  statusEl.textContent = message;
  statusEl.className = 'status';
  if (tone) {
    statusEl.classList.add(`status--${tone}`);
  }
}

function sendMessage(payload) {
  if (ws.readyState !== WebSocket.OPEN) {
    setMenuStatus('Not connected to server. Please wait or refresh.', 'error');
    return false;
  }
  ws.send(JSON.stringify(payload));
  return true;
}

function getWinner(board) {
  const wins = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];
  for (const [a, b, c] of wins) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
}

function updateTurnStatus() {
  if (!mySymbol) return;
  if (currentTurn === mySymbol) {
    setGameStatus(`Your turn (${mySymbol})`, 'turn');
  } else {
    setGameStatus(`Opponent's turn (${currentTurn})`);
  }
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
setMenuStatus('Connecting to server...', 'info');

ws.onopen = () => {
  setLobbyButtonsDisabled(false);
  setMenuStatus('');
};

ws.onerror = () => {
  setLobbyButtonsDisabled(true);
  setMenuStatus('Unable to reach server. Make sure the server is running.', 'error');
};

ws.onclose = () => {
  setLobbyButtonsDisabled(true);
  setMenuStatus('Disconnected from server. Refresh the page to reconnect.', 'error');
  if (!gameDiv.classList.contains('hidden')) {
    gameFinished = true;
    setGameStatus('Connection lost', 'lose');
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
    copyCodeBtn.textContent = 'Copied!';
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
      setMenuStatus('Share this code and wait for your friend to join.', 'info');
      break;

    case 'start':
      mySymbol = msg.symbol || (msg.replay ? mySymbol : null);
      boardState = msg.board;
      currentTurn = 'X';
      gameFinished = false;
      showGame();
      break;

    case 'update':
      boardState = msg.board;
      gameFinished = Boolean(msg.finished);
      currentTurn = msg.turn;
      if (gameFinished) {
        const winner = getWinner(boardState);
        if (winner) {
          setGameStatus(winner === mySymbol ? 'You win!' : 'You lose.', winner === mySymbol ? 'win' : 'lose');
        } else {
          setGameStatus("It's a draw!", 'draw');
        }
        replayBtn.disabled = false;
        replayBtn.textContent = 'Replay';
        ctrlDiv.classList.remove('hidden');
      } else {
        updateTurnStatus();
      }
      renderBoard();
      break;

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
  currentTurn = 'X';
  gameFinished = false;

  gameDiv.classList.add('hidden');
  ctrlDiv.classList.add('hidden');
  menu.classList.remove('hidden');
  createdDiv.classList.add('hidden');
  roomDiv.classList.add('hidden');
  roomCodeInput.value = '';
  replayBtn.disabled = false;
  replayBtn.textContent = 'Replay';
  setMenuStatus(notice, tone);
}

function showGame() {
  menu.classList.add('hidden');
  gameDiv.classList.remove('hidden');
  ctrlDiv.classList.add('hidden');
  replayBtn.disabled = false;
  replayBtn.textContent = 'Replay';

  mySymbolEl.textContent = mySymbol || '';
  mySymbolEl.className = 'symbol-badge';
  if (mySymbol === 'X') mySymbolEl.classList.add('symbol-badge--x');
  if (mySymbol === 'O') mySymbolEl.classList.add('symbol-badge--o');

  updateTurnStatus();
  renderBoard();
}

function renderBoard() {
  const fragment = document.createDocumentFragment();
  const canPlay = !gameFinished && currentTurn === mySymbol && ws.readyState === WebSocket.OPEN;

  boardState.forEach((value, i) => {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    if (value === 'X') cell.classList.add('cell--x');
    if (value === 'O') cell.classList.add('cell--o');

    const row = Math.floor(i / 3) + 1;
    const col = (i % 3) + 1;
    cell.setAttribute('aria-label', `Row ${row}, Column ${col}, ${value || 'empty'}`);
    cell.textContent = value || '';
    cell.disabled = Boolean(value) || !canPlay;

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
    setGameStatus('Waiting for opponent to replay...');
  }
};

exitBtn.onclick = () => {
  sendMessage({ type: 'exit' });
};
