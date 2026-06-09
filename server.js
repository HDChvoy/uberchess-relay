const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const wss  = new WebSocketServer({ port: PORT });
const rooms = new Map();

console.log(`ÜberChess relay running on port ${PORT}`);

wss.on('connection', ws => {
  let roomCode = null;
  let myColor  = null;

  ws.on('message', data => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }

    switch (msg.type) {

      case 'CREATE_ROOM': {
        const code = Math.random().toString(36).slice(2, 8).toUpperCase();
        rooms.set(code, { White: ws, Black: null });
        roomCode = code;
        myColor  = 'White';
        ws.send(JSON.stringify({ type: 'ROOM_CREATED', code }));
        console.log(`[${code}] Room created`);
        break;
      }

      case 'JOIN_ROOM': {
        const room = rooms.get(msg.code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'ERROR', message: 'Room not found' }));
          return;
        }
        if (room.Black) {
          ws.send(JSON.stringify({ type: 'ERROR', message: 'Room is full' }));
          return;
        }
        room.Black = ws;
        roomCode   = msg.code;
        myColor    = 'Black';
        room.White.send(JSON.stringify({ type: 'MATCH_START', your_color: 'White' }));
        room.Black.send(JSON.stringify({ type: 'MATCH_START', your_color: 'Black' }));
        console.log(`[${roomCode}] Match started`);
        break;
      }

      case 'MAKE_MOVE':
      case 'USE_POWERUP':
      case 'BUY_ITEM':
      case 'REVIVE':
      case 'CHEAT_MOVE':
      case 'PROMOTION_CHOSEN':
      case 'REMATCH': {
        const room = rooms.get(roomCode);
        if (!room || !myColor) return;
        const opponent = room[myColor === 'White' ? 'Black' : 'White'];
        if (opponent?.readyState === 1) opponent.send(data.toString());
        break;
      }
    }
  });

  ws.on('close', () => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    const opponent = room[myColor === 'White' ? 'Black' : 'White'];
    if (opponent?.readyState === 1)
      opponent.send(JSON.stringify({ type: 'OPPONENT_DISCONNECTED' }));
    rooms.delete(roomCode);
    console.log(`[${roomCode}] Room closed`);
  });

  ws.on('error', err => console.error('WebSocket error:', err.message));
});