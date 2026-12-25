import { io, Socket } from 'socket.io-client';
import { getAuthHeaders } from './api';

/** The stored session token, when this browser keeps one. Otherwise the cookie travels. */
const sessionToken = (): string | undefined => getAuthHeaders().Authorization?.replace(/^Bearer /, '');

class SocketService {
    private static instance: SocketService;
    private socket: Socket;
    /** The shop being listened to, asked for again after every reconnect. */
    private storeId: string | null = null;

    private constructor() {
        // Assume backend is on port 5000
        const SOCKET_URL = import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL.replace('/api', '') : 'http://localhost:5000';
        this.socket = io(SOCKET_URL, {
            transports: ['websocket'],
            autoConnect: true,
            withCredentials: true,
            // A function, so each reconnect carries the session as it is then.
            auth: (cb) => cb({ token: sessionToken() }),
        });

        this.socket.on('connect', () => this.askToJoin(true));
        // The server ends the connection when a session or shop changes, and
        // socket.io does not come back from that on its own.
        this.socket.on('disconnect', (reason) => {
            if (reason === 'io server disconnect' && this.storeId) setTimeout(() => this.socket.connect(), 1000);
        });
    }

    public static getInstance(): SocketService {
        if (!SocketService.instance) {
            SocketService.instance = new SocketService();
        }
        return SocketService.instance;
    }

    public getSocket(): Socket {
        return this.socket;
    }

    /**
     * Ask for the shop's live updates. The server only agrees for the shop the
     * signed-in user is in. A refusal can just mean this connection was opened
     * before they signed in, so it is reopened once with the session of now.
     */
    private askToJoin(justConnected = false) {
        const storeId = this.storeId;
        if (!storeId || !this.socket.connected) return;
        this.socket.emit('join_store', storeId, (reply?: { ok?: boolean }) => {
            if (reply?.ok || justConnected || this.storeId !== storeId) return;
            this.socket.disconnect().connect();
        });
    }

    public joinStore(storeId: string) {
        this.storeId = storeId;
        this.askToJoin();
    }

    public leaveStore(storeId: string) {
        if (this.storeId === storeId) this.storeId = null;
        this.socket.emit('leave_store', storeId);
    }

    public on(event: string, callback: (...args: any[]) => void) {
        this.socket.on(event, callback);
    }

    public off(event: string, callback: (...args: any[]) => void) {
        this.socket.off(event, callback);
    }

    public disconnect() {
        if (this.socket) {
            this.socket.disconnect();
        }
    }
}

export default SocketService;
